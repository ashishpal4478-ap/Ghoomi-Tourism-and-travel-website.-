const crypto = require('crypto')
const express = require('express')
const mongoose = require('mongoose')

const Booking = require('../models/Booking')
const Notification = require('../models/Notification')
const env = require('../config/env')
const { requireDatabase } = require('../middleware/dbReady')
const { requireAuth } = require('../middleware/auth')
const { validateBody } = require('../middleware/validate')
const { createBookingSchema } = require('../utils/schemas')
const { sanitizeText } = require('../utils/normalize')
const { resolveOptionalPackageId } = require('../utils/packageRef')

const router = express.Router()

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

router.get('/', requireDatabase, requireAuth, async (req, res, next) => {
  try {
    const bookings = await Booking.find({ user: req.user._id }).sort({ createdAt: -1 }).lean()
    return res.status(200).json({
      success: true,
      bookings,
    })
  } catch (err) {
    return next(err)
  }
})

router.get('/:id', requireDatabase, requireAuth, async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found.',
      })
    }

    const booking = await Booking.findById(req.params.id).lean()
    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found.',
      })
    }

    if (String(booking.user) !== String(req.user._id)) {
      return res.status(403).json({
        success: false,
        message: 'You are not authorized to access this booking.',
      })
    }

    return res.status(200).json({
      success: true,
      booking,
    })
  } catch (err) {
    return next(err)
  }
})

router.post('/', requireDatabase, requireAuth, validateBody(createBookingSchema), async (req, res, next) => {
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
      return res.status(400).json({
        success: false,
        message: 'Invalid information. Please check your details.',
      })
    }

    const todayUtc = normalizeDateDay(new Date())
    if (travelDate.getTime() < todayUtc.getTime()) {
      return res.status(400).json({
        success: false,
        message: 'Travel date cannot be in the past.',
      })
    }

    const pkgCheck = await resolveOptionalPackageId(body.packageId)
    if (!pkgCheck.ok) {
      return res.status(pkgCheck.status).json({
        success: false,
        message: pkgCheck.message,
      })
    }
    const packageId = pkgCheck.packageId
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
        return res.status(409).json({
          success: false,
          message: 'Duplicate booking submission blocked. Your existing booking is preserved.',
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
      return res.status(409).json({
        success: false,
        message: 'A booking for this service, destination, and date already exists.',
        booking: duplicateTrip,
      })
    }

    const booking = new Booking({
      bookingCode: generateBookingCode(new Date()),
      user: req.user._id,
      packageId,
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
        console.warn('[BOOKINGS] Failed to create booking notification:', notifErr?.message || 'Unknown error')
      }
    })

    return res.status(201).json({
      success: true,
      message: 'Booking submitted successfully!',
      booking,
    })
  } catch (err) {
    if (err && err.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'Duplicate booking submission blocked.',
      })
    }
    return next(err)
  }
})

router.patch('/:id/cancel', requireDatabase, requireAuth, async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found.',
      })
    }

    const booking = await Booking.findById(req.params.id)
    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found.',
      })
    }

    if (String(booking.user) !== String(req.user._id)) {
      return res.status(403).json({
        success: false,
        message: 'You are not authorized to modify this booking.',
      })
    }

    if (booking.status === 'CONFIRMED_BY_PROVIDER' || booking.paymentStatus === 'VERIFIED_PAID') {
      return res.status(409).json({
        success: false,
        message: 'Confirmed or paid bookings cannot be cancelled automatically. Please contact support.',
      })
    }

    booking.status = 'CANCELLED'
    await booking.save()

    return res.status(200).json({
      success: true,
      message: 'Booking cancelled successfully.',
      booking,
    })
  } catch (err) {
    return next(err)
  }
})

module.exports = router
