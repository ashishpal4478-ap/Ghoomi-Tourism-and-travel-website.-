const crypto = require('crypto')
const Booking = require('../models/Booking')
const Notification = require('../models/Notification')
const env = require('../config/env')
const { sanitizeText, sanitizeLogText } = require('../utils/normalize')
const { resolveOptionalPackageId } = require('../utils/packageRef')
const { parseBoundedLimit } = require('../utils/queryHelpers')
const { sendSuccess, sendError, isValidObjectId } = require('../utils/apiResponse')

const ALLOWED_CATEGORIES = new Set(['holiday', 'hotel', 'transport', 'tour', 'restaurant'])
const ALLOWED_PASSENGER_CATEGORIES = new Set(['ADULT', 'CHILD', 'INFANT', 'SENIOR'])

function generateBookingCode(dateObj) {
  const yyyy = dateObj.getUTCFullYear()
  const mm = String(dateObj.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(dateObj.getUTCDate()).padStart(2, '0')
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase()
  return `GHM-${yyyy}${mm}${dd}-${suffix}`
}

function normalizeDateDay(rawDate) {
  const parsed = new Date(rawDate)
  if (Number.isNaN(parsed.getTime())) return null
  return new Date(Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate()))
}

async function listMyBookings(req, res, next) {
  try {
    const limit = parseBoundedLimit(req.query.limit, { defaultLimit: 50, maxLimit: 100 })
    const bookings = await Booking.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(limit).lean()
    return sendSuccess(res, 200, { bookings })
  } catch (err) {
    return next(err)
  }
}

async function getBookingById(req, res, next) {
  try {
    if (!isValidObjectId(req.params.id)) {
      return sendError(res, 404, 'Booking not found.')
    }

    const booking = await Booking.findById(req.params.id).lean()
    if (!booking) {
      return sendError(res, 404, 'Booking not found.')
    }

    if (String(booking.user) !== String(req.user._id)) {
      return sendError(res, 403, 'You are not authorized to access this booking.')
    }

    return sendSuccess(res, 200, { booking })
  } catch (err) {
    return next(err)
  }
}

async function createBooking(req, res, next) {
  try {
    const body = req.validatedBody
    const serviceName = body.serviceName
    const serviceCategory = ALLOWED_CATEGORIES.has(body.serviceCategory) ? body.serviceCategory : 'holiday'
    const customerName = body.customerName || req.user.name
    const customerEmail = body.customerEmail || req.user.email
    const customerPhone = body.customerPhone || req.user.phone
    const destination = body.destination
    const pickupLocation = body.pickupLocation || ''
    const notes = body.notes || ''
    const travelDate = normalizeDateDay(body.travelDate)
    const travellerCount = body.travellerCount
    const idempotencyKey = body.idempotencyKey || undefined

    if (!customerName || !customerEmail || !customerPhone || !travelDate) {
      return sendError(res, 400, 'Invalid information. Please check your details.')
    }

    const todayUtc = normalizeDateDay(new Date())
    if (travelDate.getTime() < todayUtc.getTime()) {
      return sendError(res, 400, 'Travel date cannot be in the past.')
    }

    const pkgCheck = await resolveOptionalPackageId(body.packageId)
    if (!pkgCheck.ok) {
      return sendError(res, pkgCheck.status, pkgCheck.message)
    }

    const pkgUnitMinor = pkgCheck.packageDoc
      ? Number.isInteger(pkgCheck.packageDoc.estimatedPriceMinor) && pkgCheck.packageDoc.estimatedPriceMinor >= 0
        ? pkgCheck.packageDoc.estimatedPriceMinor
        : Math.round((Number(pkgCheck.packageDoc.estimatedPriceInr) || 0) * 100)
      : 0
    const computedTotalAmountMinor = pkgUnitMinor * travellerCount

    const passengers = Array.isArray(body.passengers)
      ? body.passengers
          .slice(0, 30)
          .map((p) => ({
            name: sanitizeText(p?.name, 120),
            age: Number.isFinite(Number(p?.age)) ? Math.max(0, Math.min(120, Number(p.age))) : undefined,
            category: ALLOWED_PASSENGER_CATEGORIES.has(p?.category) ? p.category : 'ADULT',
          }))
          .filter((p) => p.name.length > 0)
      : []

    if (idempotencyKey) {
      const existingByKey = await Booking.findOne({ user: req.user._id, idempotencyKey }).lean()
      if (existingByKey) {
        return sendError(res, 409, 'Duplicate booking submission blocked. Your existing booking is preserved.', {
          booking: existingByKey,
        })
      }
    }

    const duplicateTrip = await Booking.findOne({
      user: req.user._id,
      serviceName,
      destination,
      travelDate,
      status: { $ne: 'CANCELLED' },
    }).lean()

    if (duplicateTrip) {
      return sendError(res, 409, 'A booking for this service, destination, and date already exists.', {
        booking: duplicateTrip,
      })
    }

    const booking = new Booking({
      bookingCode: generateBookingCode(new Date()),
      user: req.user._id,
      packageId: pkgCheck.packageId,
      serviceName,
      serviceCategory,
      customerName,
      customerEmail,
      customerPhone,
      travelDate,
      pickupLocation,
      destination,
      travellerCount,
      passengers,
      notes,
      status: 'PENDING_REVIEW',
      paymentStatus: 'UNPAID',
      totalAmountMinor: computedTotalAmountMinor,
      idempotencyKey,
    })

    await booking.save()

    await Notification.create({
      user: req.user._id,
      type: 'BOOKING',
      title: `Booking request ${booking.bookingCode} received`,
      message: `Your request for ${booking.serviceName} to ${booking.destination} is saved as pending review.`,
    }).catch((notifErr) => {
      if (env.nodeEnv !== 'test') {
        console.warn('[BOOKINGS] Failed to create booking notification:', sanitizeLogText(notifErr?.message || 'Unknown error'))
      }
    })

    return sendSuccess(res, 201, {
      message: 'Booking submitted successfully!',
      booking,
    })
  } catch (err) {
    if (err && err.code === 11000) {
      return sendError(res, 409, 'Duplicate booking submission blocked.')
    }
    return next(err)
  }
}

async function cancelBooking(req, res, next) {
  try {
    if (!isValidObjectId(req.params.id)) {
      return sendError(res, 404, 'Booking not found.')
    }

    const booking = await Booking.findOneAndUpdate(
      {
        _id: req.params.id,
        user: req.user._id,
        status: { $ne: 'CONFIRMED_BY_PROVIDER' },
        paymentStatus: { $ne: 'VERIFIED_PAID' },
      },
      { $set: { status: 'CANCELLED' } },
      { returnDocument: 'after' }
    )

    if (!booking) {
      const existing = await Booking.findById(req.params.id).select('user status paymentStatus').lean()
      if (!existing) {
        return sendError(res, 404, 'Booking not found.')
      }
      if (String(existing.user) !== String(req.user._id)) {
        return sendError(res, 403, 'You are not authorized to modify this booking.')
      }
      return sendError(
        res,
        409,
        'Confirmed or paid bookings cannot be cancelled automatically. Please contact support.'
      )
    }

    return sendSuccess(res, 200, {
      message: 'Booking cancelled successfully.',
      booking,
    })
  } catch (err) {
    return next(err)
  }
}

module.exports = {
  listMyBookings,
  getBookingById,
  createBooking,
  cancelBooking,
}
