const express = require('express')
const Payment = require('../models/Payment')
const { requireDatabase } = require('../middleware/dbReady')
const { requireAuth } = require('../middleware/auth')

const router = express.Router()

router.get('/', requireDatabase, requireAuth, async (req, res, next) => {
  try {
    const payments = await Payment.find({ user: req.user._id }).sort({ createdAt: -1 }).lean()
    return res.status(200).json({
      success: true,
      payments,
    })
  } catch (err) {
    return next(err)
  }
})

// Payment execution requires verified payment gateway integration; never accept unverified client-marked success.
router.post('/', requireDatabase, requireAuth, (_req, res) => {
  return res.status(503).json({
    success: false,
    message: 'Payment gateway integration is not configured yet. No payment has been processed.',
  })
})

module.exports = router
