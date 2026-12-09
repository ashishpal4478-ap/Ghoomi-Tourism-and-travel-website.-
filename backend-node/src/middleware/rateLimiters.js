const rateLimit = require('express-rate-limit')

const isTest = process.env.NODE_ENV === 'test'

/**
 * NOTE: Uses process-local MemoryStore for single-instance deployment.
 * Multi-instance horizontal scaling requires a shared store (e.g., rate-limit-redis).
 */
function createRateLimiters({
  windowMs = 15 * 60 * 1000,
  authMax = isTest ? 500 : 25,
  otpMax = isTest ? 500 : 10,
  adminMax = isTest ? 500 : 60,
  apiMax = isTest ? 1000 : 200,
} = {}) {
  const authLimiter = rateLimit({
    windowMs,
    max: authMax,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      message: 'Too many authentication attempts. Please try again later.',
    },
  })

  const otpLimiter = rateLimit({
    windowMs,
    max: otpMax,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      message: 'Too many OTP requests. Please wait before trying again.',
    },
  })

  const adminLimiter = rateLimit({
    windowMs,
    max: adminMax,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      message: 'Too many administrative requests. Please slow down and try again.',
    },
  })

  const apiLimiter = rateLimit({
    windowMs,
    max: apiMax,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      message: 'Too many requests. Please slow down and try again.',
    },
  })

  return { authLimiter, otpLimiter, adminLimiter, apiLimiter }
}

const { authLimiter, otpLimiter, adminLimiter, apiLimiter } = createRateLimiters()

module.exports = {
  createRateLimiters,
  authLimiter,
  otpLimiter,
  adminLimiter,
  apiLimiter,
}
