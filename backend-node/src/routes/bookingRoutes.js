const crypto = require('crypto')
const express = require('express')
const mongoose = require('mongoose')

const Booking = require('../models/Booking')
const Package = require('../models/Package')
const Notification = require('../models/Notification')
const { requireDatabase } = require('../middleware/dbReady')
const { requireAuth } = require('../middleware/auth')
const {
  normalizeEmail,
  isValidEmail,
  normalizePhone,
  sanitizeText,
} = require('../utils/normalize')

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

router.post('/', requireDatabase, requireAuth, async (req, res, next) => {
  try {
    const body = req.body || {}
    const serviceName = sanitizeText(body.serviceName, 180)
    const serviceCategory = ALLOWED_CATEGORIES.has(body.serviceCategory) ? body.serviceCategory : 'holiday'
    const customerName = sanitizeText(body.customerName || req.user.name, 120)
    const customerEmail = normalizeEmail(body.customerEmail || req.user.email)
    const customerPhone = normalizePhone(body.customerPhone || req.user.phone)
    const destination = sanitizeText(body.destination, 160)
    const pickupLocation = sanitizeText(body.pickupLocation || '', 160)
    const notes = sanitizeText(body.notes || '', 1000)
    const travelDate = normalizeDateDay(body.travelDate)
    const travellerCount = Number(body.travellerCount ?? 1)
    const idempotencyKey =
      typeof body.idempotencyKey === 'string' && body.idempotencyKey.trim()
        ? body.idempotencyKey.trim().slice(0, 120)
        : undefined

    if (
      !serviceName ||
      !customerName ||
      !isValidEmail(customerEmail) ||
      !customerPhone ||
      !destination ||
      !travelDate ||
      !Number.isInteger(travellerCount) ||
      travellerCount < 1 ||
      travellerCount > 30
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid information. Please check your details.',
      })
    }

    let packageId = null
    if (body.packageId && mongoose.Types.ObjectId.isValid(body.packageId)) {
      const pkgExists = await Package.findById(body.packageId).select('_id')
      if (pkgExists) packageId = pkgExists._id
    }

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
      idempotencyKey,
    })

    await booking.save()

    await Notification.create({
      user: req.user._id,
      type: 'BOOKING',
      title: `Booking request ${booking.bookingCode} received`,
      message: `Your request for ${booking.serviceName} to ${booking.destination} is saved as pending review.`,
    }).catch(() => {})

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
