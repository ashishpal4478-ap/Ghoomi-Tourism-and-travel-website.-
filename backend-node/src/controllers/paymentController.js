const Payment = require('../models/Payment')
const { parseBoundedLimit } = require('../utils/queryHelpers')
const { sendSuccess, sendError } = require('../utils/apiResponse')

async function listPayments(req, res, next) {
  try {
    const limit = parseBoundedLimit(req.query.limit, { defaultLimit: 50, maxLimit: 100 })
    const payments = await Payment.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(limit).lean()
    return sendSuccess(res, 200, { payments })
  } catch (err) {
    return next(err)
  }
}

// Payment execution requires verified payment gateway integration; never accept unverified client-marked success.
function processPaymentDisabled(_req, res) {
  return sendError(
    res,
    503,
    'Payment gateway integration is not configured yet. No payment has been processed.'
  )
}

module.exports = {
  listPayments,
  processPaymentDisabled,
}
