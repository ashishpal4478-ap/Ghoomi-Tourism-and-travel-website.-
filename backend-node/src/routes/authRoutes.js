const express = require('express')

const { requireDatabase } = require('../middleware/dbReady')
const { requireAuth } = require('../middleware/auth')
const { authLimiter, otpLimiter } = require('../middleware/rateLimiters')
const { validateBody } = require('../middleware/validate')
const {
  registerSchema,
  loginSchema,
  forgotPasswordSchema,
  verifyOtpSchema,
  verifySignupOtpSchema,
  resendSignupOtpSchema,
  emailLoginSendSchema,
  emailLoginVerifySchema,
  mobileOtpSendSchema,
  mobileOtpVerifySchema,
  resetPasswordSchema,
  mfaCodeSchema,
  mfaEnableSchema,
  mfaDisableSchema,
} = require('../validators')
const {
  requireMobileLoginEnabled,
  initCsrf,
  checkUsername,
  register,
  verifySignupOtp,
  resendSignupOtp,
  login,
  emailOtpHandlers,
  mobileOtpHandlers,
  logout,
  getCurrentUser,
  forgotPassword,
  verifyPasswordResetOtp,
  resetPassword,
  googleOAuthRedirect,
  googleOAuthStart,
  googleOAuthCallback,
} = require('../controllers/authController')
const {
  getMfaStatus,
  setupMfa,
  enableMfa,
  verifyMfaChallenge,
  regenerateRecoveryCodes,
  disableMfa,
} = require('../controllers/mfaController')

const router = express.Router()

router.get('/csrf', initCsrf)
router.get('/username/check', authLimiter, requireDatabase, checkUsername)

router.post('/register', authLimiter, otpLimiter, requireDatabase, validateBody(registerSchema), register)
router.post('/signup/verify-otp', otpLimiter, requireDatabase, validateBody(verifySignupOtpSchema), verifySignupOtp)
router.post('/signup/resend-otp', otpLimiter, requireDatabase, validateBody(resendSignupOtpSchema), resendSignupOtp)

router.post('/login', authLimiter, requireDatabase, validateBody(loginSchema, 'Invalid email or password.'), login)

router.post('/email/send-otp', otpLimiter, requireDatabase, validateBody(emailLoginSendSchema), emailOtpHandlers.sendHandler)
router.post('/email/verify-otp', otpLimiter, requireDatabase, validateBody(emailLoginVerifySchema), emailOtpHandlers.verifyHandler)

router.post('/mobile/send-otp', otpLimiter, requireMobileLoginEnabled, requireDatabase, validateBody(mobileOtpSendSchema), mobileOtpHandlers.sendHandler)
router.post('/mobile/verify-otp', otpLimiter, requireMobileLoginEnabled, requireDatabase, validateBody(mobileOtpVerifySchema), mobileOtpHandlers.verifyHandler)

router.post('/logout', logout)
router.get('/me', requireDatabase, requireAuth, getCurrentUser)

router.post('/password/forgot', otpLimiter, requireDatabase, validateBody(forgotPasswordSchema), forgotPassword)
router.post('/password/verify-otp', otpLimiter, requireDatabase, validateBody(verifyOtpSchema), verifyPasswordResetOtp)
router.post('/password/reset', authLimiter, requireDatabase, validateBody(resetPasswordSchema), resetPassword)

router.get('/oauth/google', authLimiter, googleOAuthRedirect)
router.post('/oauth/google/start', authLimiter, googleOAuthStart)
router.get('/oauth/google/callback', authLimiter, requireDatabase, googleOAuthCallback)

router.get('/mfa/status', requireDatabase, requireAuth, getMfaStatus)
router.post('/mfa/setup', authLimiter, requireDatabase, requireAuth, setupMfa)
router.post('/mfa/enable', authLimiter, requireDatabase, requireAuth, validateBody(mfaEnableSchema), enableMfa)
router.post('/mfa/verify', authLimiter, requireDatabase, validateBody(mfaCodeSchema), verifyMfaChallenge)
router.post('/mfa/recovery', authLimiter, requireDatabase, requireAuth, validateBody(mfaCodeSchema), regenerateRecoveryCodes)
router.post('/mfa/disable', authLimiter, requireDatabase, requireAuth, validateBody(mfaDisableSchema), disableMfa)

module.exports = router
