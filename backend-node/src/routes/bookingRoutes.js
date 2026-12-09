const express = require('express')
const { requireDatabase } = require('../middleware/dbReady')
const { requireAuth } = require('../middleware/auth')
const { validateBody } = require('../middleware/validate')
const { createBookingSchema } = require('../validators')
const {
  listMyBookings,
  getBookingById,
  createBooking,
  cancelBooking,
} = require('../controllers/bookingController')

const router = express.Router()

router.get('/', requireDatabase, requireAuth, listMyBookings)
router.get('/:id', requireDatabase, requireAuth, getBookingById)
router.post('/', requireDatabase, requireAuth, validateBody(createBookingSchema), createBooking)
router.patch('/:id/cancel', requireDatabase, requireAuth, cancelBooking)

module.exports = router
