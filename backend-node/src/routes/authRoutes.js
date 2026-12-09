const crypto = require('crypto')
const express = require('express')
const bcrypt = require('bcryptjs')

const env = require('../config/env')
const User = require('../models/User')
const Notification = require('../models/Notification')
const { requireDatabase } = require('../middleware/dbReady')
const {
  RESET_GRANT_COOKIE,
  OAUTH_STATE_COOKIE,
  OAUTH_MODE_COOKIE,
  setSessionCookie,
  clearSessionCookie,
  setOAuthStateCookie,
  clearOAuthStateCookie,
  setOAuthModeCookie,
  clearOAuthModeCookie,
  setCsrfCookie,
  clearCsrfCookie,
  setResetGrantCookie,
  clearResetGrantCookie,
  verifyResetGrantToken,
  extractSessionToken,
  verifySessionJwt,
  requireAuth,
} = require('../middleware/auth')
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
} = require('../utils/schemas')
const { isSmtpConfigured, sendOtpEmail, sendSignupOtpEmail, sendEmailLoginOtpEmail } = require('../utils/mailer')
const { isSmsConfigured, sendSmsOtp } = require('../utils/smsProvider')
const {
  normalizeUsername,
  usernameValidationError,
  classifyLoginIdentifier,
} = require('../utils/normalize')
const {
  isGoogleOAuthConfigured,
  generateOAuthState,
  isStateValid,
  buildGoogleAuthorizationUrl,
  buildFrontendRedirectUrl,
  exchangeCodeForTokens,
  fetchGoogleUserInfo,
  processGoogleOAuthUser,
} = require('../services/oauthService')

const router = express.Router()

const ALLOWED_BUSINESS_CATEGORIES = new Set(['hotels', 'restaurants', 'tours'])
const OTP_EXPIRY_MS = 10 * 60 * 1000
const MOBILE_OTP_EXPIRY_MS = 5 * 60 * 1000
const OTP_COOLDOWN_SECONDS = 60
const OTP_MAX_ATTEMPTS = 5
const DUMMY_PASSWORD_HASH = '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy'

const sharedUnknownCooldowns = new Map()

function getUnknownCooldownRemaining(purpose, identifier, now = Date.now()) {
  const key = `${purpose}:${String(identifier || '').trim().toLowerCase()}`
  const untilMs = sharedUnknownCooldowns.get(key)
  if (!untilMs || untilMs <= now) {
    sharedUnknownCooldowns.delete(key)
    return 0
  }
  return Math.max(1, Math.ceil((untilMs - now) / 1000))
}

function recordUnknownCooldown(purpose, identifier, now = Date.now()) {
  if (sharedUnknownCooldowns.size > 5000) {
    for (const [k, exp] of sharedUnknownCooldowns.entries()) {
      if (exp <= now) sharedUnknownCooldowns.delete(k)
    }
  }
  const key = `${purpose}:${String(identifier || '').trim().toLowerCase()}`
  sharedUnknownCooldowns.set(key, now + OTP_COOLDOWN_SECONDS * 1000)
}

async function equalizeOtpTiming() {
  await bcrypt.hash('000000', 10).catch(() => {})
}

function isMobilePasswordLoginReady() {
  if (!env.mobileLoginEnabled) return false
  return env.nodeEnv === 'test' || isSmsConfigured()
}

function requireMobileLoginEnabled(_req, res, next) {
  if (!env.mobileLoginEnabled) {
    return res.status(403).json({
      success: false,
      code: 'MOBILE_LOGIN_DISABLED',
      message:
        'Mobile number login is currently disabled until SMS OTP provider credentials are configured. Please sign in with your email or username.',
    })
  }
  return next()
}

async function generateOtpRecord(now = Date.now(), expiryMs = OTP_EXPIRY_MS) {
  const otp = String(crypto.randomInt(100000, 1000000))
  const otpHash = await bcrypt.hash(otp, 10)
  return {
    otp,
    record: {
      otpHash,
      expiresAt: new Date(now + expiryMs),
      attempts: 0,
      used: false,
      lastSentAt: new Date(now),
    },
  }
}

function getCooldownRemainingSeconds(record, now = Date.now()) {
  const lastSent = record?.lastSentAt ? new Date(record.lastSentAt).getTime() : 0
  if (!lastSent) return 0
  const elapsedSec = Math.floor((now - lastSent) / 1000)
  return elapsedSec < OTP_COOLDOWN_SECONDS ? OTP_COOLDOWN_SECONDS - elapsedSec : 0
}

async function verifyUserOtpField(user, fieldName, otp) {
  const record = user?.[fieldName]
  if (!record || !record.otpHash || record.used) {
    return { ok: false, status: 400, message: 'Invalid or expired verification code.' }
  }

  if (!record.expiresAt || new Date(record.expiresAt).getTime() <= Date.now()) {
    return { ok: false, status: 400, message: 'Verification code has expired. Please request a new OTP.' }
  }

  if ((record.attempts || 0) >= OTP_MAX_ATTEMPTS) {
    return { ok: false, status: 429, message: 'Too many invalid OTP attempts. Please request a new OTP.' }
  }

  const matches = await bcrypt.compare(otp, record.otpHash)
  if (!matches) {
    user[fieldName].attempts = (record.attempts || 0) + 1
    await user.save()
    if (user[fieldName].attempts >= OTP_MAX_ATTEMPTS) {
      return { ok: false, status: 429, message: 'Too many invalid OTP attempts. Please request a new OTP.' }
    }
    return { ok: false, status: 400, message: 'Invalid or expired verification code.' }
  }

  user[fieldName].used = true
  await user.save()
  return { ok: true }
}

router.get('/csrf', (_req, res) => {
  setCsrfCookie(res)
  return res.status(200).json({
    success: true,
    message: 'CSRF token initialized.',
  })
})

router.get('/username/check', authLimiter, requireDatabase, async (req, res, next) => {
  try {
    const rawUsername = typeof req.query.username === 'string' ? req.query.username : ''
    const formatError = usernameValidationError(rawUsername)
    if (formatError) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_USERNAME',
        message: formatError,
      })
    }

    const username = normalizeUsername(rawUsername)
    const existing = await User.findOne({ username })
      .collation({ locale: 'en', strength: 2 })
      .select('_id')
      .lean()

    return res.status(200).json({
      success: true,
      username,
      available: !existing,
    })
  } catch (err) {
    return next(err)
  }
})

router.post('/register', authLimiter, otpLimiter, requireDatabase, validateBody(registerSchema), async (req, res, next) => {
  try {
    const body = req.validatedBody
    const { name, username, email, phone, password, accountType } = body

    let businessCategories
    let businessDetails
    if (accountType === 'partner_application') {
      const rawCategories = Array.isArray(body.businessCategories) ? body.businessCategories : []
      businessCategories = rawCategories.filter((c) => ALLOWED_BUSINESS_CATEGORIES.has(c))
      const rawDetails = body.businessDetails && typeof body.businessDetails === 'object' ? body.businessDetails : {}
      const businessName = rawDetails.businessName || ''
      const businessType = rawDetails.businessType || ''
      const city = rawDetails.city || ''

      if (businessCategories.length === 0 || !businessName || !businessType || !city) {
        return res.status(400).json({
          success: false,
          message: 'Invalid information. Please check your details.',
        })
      }
      businessDetails = { businessName, businessType, city }
    }

    if (username) {
      const existingUsername = await User.findOne({ username })
        .collation({ locale: 'en', strength: 2 })
        .select('_id')
        .lean()
      if (existingUsername) {
        return res.status(409).json({
          success: false,
          code: 'USERNAME_TAKEN',
          message: 'This username is already taken. Please choose another.',
        })
      }
    }

    const existing = await User.findOne({ $or: [{ email }, { phone }] }).select('_id')
    if (existing) {
      return res.status(409).json({
        success: false,
        message: 'You are already registered. Please login.',
      })
    }

    if (!isSmtpConfigured()) {
      return res.status(503).json({
        success: false,
        message: 'Email OTP delivery is not configured yet. Please configure SMTP credentials in backend .env.',
      })
    }

    const passwordHash = await bcrypt.hash(password, 12)
    const { otp, record } = await generateOtpRecord()

    const user = new User({
      name,
      ...(username ? { username } : {}),
      email,
      phone,
      phoneVerified: false,
      phoneVerifiedAt: null,
      passwordHash,
      tokenVersion: 0,
      accountType,
      // Partner application never grants administrator privileges
      role: accountType === 'partner_application' ? 'PARTNER_APPLICANT' : 'USER',
      businessCategories,
      businessDetails,
      signupOtp: record,
      verificationStatus: 'PENDING_EMAIL',
      emailVerifiedAt: null,
      isActive: false,
    })

    await user.save()

    try {
      await sendSignupOtpEmail({ to: user.email, otp, name: user.name })
    } catch (mailErr) {
      // Safe rollback: remove only the exact pending registration created in this request
      await User.deleteOne({
        _id: user._id,
        isActive: false,
        verificationStatus: 'PENDING_EMAIL',
      }).catch(() => {})

      if (mailErr && mailErr.code === 'SMTP_NOT_CONFIGURED') {
        return res.status(503).json({
          success: false,
          message: mailErr.message,
        })
      }
      return res.status(502).json({
        success: false,
        message: 'Unable to send verification email right now. Please try again later.',
      })
    }

    return res.status(201).json({
      success: true,
      requiresVerification: true,
      retryAfterSeconds: OTP_COOLDOWN_SECONDS,
      message: 'Account created. Please check your email for the 6-digit verification code.',
      user: user.toSafeJSON(),
    })
  } catch (err) {
    if (err && err.code === 11000) {
      const isUsernameDup = Boolean(
        err.keyPattern?.username || String(err.message || '').includes('uniq_user_username')
      )
      if (isUsernameDup) {
        return res.status(409).json({
          success: false,
          code: 'USERNAME_TAKEN',
          message: 'This username is already taken. Please choose another.',
        })
      }
      return res.status(409).json({
        success: false,
        message: 'You are already registered. Please login.',
      })
    }
    return next(err)
  }
})

router.post(
  '/signup/verify-otp',
  otpLimiter,
  requireDatabase,
  validateBody(verifySignupOtpSchema),
  async (req, res, next) => {
    try {
      const { email, otp } = req.validatedBody

      const user = await User.findOne({ email }).select('+signupOtp.otpHash')
      if (!user || user.isActive || user.verificationStatus !== 'PENDING_EMAIL') {
        return res.status(400).json({
          success: false,
          message: 'Invalid or expired verification code.',
        })
      }

      const result = await verifyUserOtpField(user, 'signupOtp', otp)
      if (!result.ok) {
        return res.status(result.status).json({
          success: false,
          message: result.message,
        })
      }

      user.isActive = true
      user.verificationStatus = 'VERIFIED'
      user.emailVerifiedAt = new Date()
      await user.save()

      await Notification.create({
        user: user._id,
        type: 'ACCOUNT',
        title: 'Welcome to GHOOMI',
        message:
          user.accountType === 'partner_application'
            ? 'Your partner application account was verified and is pending review.'
            : 'Your GHOOMI traveller account was verified and activated.',
      }).catch(() => {})

      return res.status(200).json({
        success: true,
        message: 'Email verified successfully. You can now sign in.',
        user: user.toSafeJSON(),
      })
    } catch (err) {
      return next(err)
    }
  }
)

router.post(
  '/signup/resend-otp',
  otpLimiter,
  requireDatabase,
  validateBody(resendSignupOtpSchema),
  async (req, res, next) => {
    try {
      const { email } = req.validatedBody

      if (!isSmtpConfigured()) {
        return res.status(503).json({
          success: false,
          message: 'Email OTP delivery is not configured yet. Please configure SMTP credentials in backend .env.',
        })
      }

      const genericSuccess = {
        success: true,
        message: 'If an eligible pending registration exists for this email, a verification code has been sent.',
        retryAfterSeconds: OTP_COOLDOWN_SECONDS,
      }

      const user = await User.findOne({ email }).select('+signupOtp.otpHash')
      if (!user || user.isActive || user.verificationStatus !== 'PENDING_EMAIL') {
        const remainingSec = getUnknownCooldownRemaining('signup_resend', email)
        if (remainingSec > 0) {
          return res.status(429).json({
            success: false,
            message: `Please wait ${remainingSec}s before requesting another OTP.`,
            retryAfterSeconds: remainingSec,
          })
        }
        recordUnknownCooldown('signup_resend', email)
        await equalizeOtpTiming()
        return res.status(200).json(genericSuccess)
      }

      const remainingSec = getCooldownRemainingSeconds(user.signupOtp)
      if (remainingSec > 0) {
        return res.status(429).json({
          success: false,
          message: `Please wait ${remainingSec}s before requesting another OTP.`,
          retryAfterSeconds: remainingSec,
        })
      }

      const prevSignupOtp = user.signupOtp ? user.signupOtp.toObject?.() || { ...user.signupOtp } : undefined
      const { otp, record } = await generateOtpRecord()
      user.signupOtp = record
      await user.save()

      try {
        await sendSignupOtpEmail({ to: user.email, otp, name: user.name })
      } catch (mailErr) {
        user.signupOtp = prevSignupOtp
        await user.save().catch(() => {})
        if (mailErr && mailErr.code === 'SMTP_NOT_CONFIGURED') {
          return res.status(503).json({
            success: false,
            message: mailErr.message,
          })
        }
        return res.status(502).json({
          success: false,
          message: 'Unable to send verification email right now. Please try again later.',
        })
      }

      return res.status(200).json(genericSuccess)
    } catch (err) {
      return next(err)
    }
  }
)

router.post(
  '/login',
  authLimiter,
  requireDatabase,
  validateBody(loginSchema, 'Invalid email or password.'),
  async (req, res, next) => {
    try {
      const { identifier, email, password, rememberMe } = req.validatedBody
      const rawInput = (identifier || email || '').trim()
      const usedLegacyEmailField = Boolean(!identifier && email)
      const classified = classifyLoginIdentifier(rawInput)
      const genericInvalidMessage =
        usedLegacyEmailField || classified.type === 'email'
          ? 'Invalid email or password.'
          : 'Invalid login credentials.'

      if (classified.type === 'invalid') {
        return res.status(401).json({
          success: false,
          message: genericInvalidMessage,
        })
      }

      if (classified.type === 'phone' && !isMobilePasswordLoginReady()) {
        return res.status(403).json({
          success: false,
          code: 'MOBILE_LOGIN_DISABLED',
          message:
            'Mobile number login is currently disabled until SMS OTP provider credentials are configured. Please sign in with your email or username.',
        })
      }

      let user = null
      if (classified.type === 'email') {
        user = await User.findOne({ email: classified.value }).select('+passwordHash')
      } else if (classified.type === 'phone') {
        user = await User.findOne({ phone: classified.value }).select('+passwordHash')
      } else {
        user = await User.findOne({ username: classified.value })
          .collation({ locale: 'en', strength: 2 })
          .select('+passwordHash')
      }

      if (!user) {
        await bcrypt.compare(password, DUMMY_PASSWORD_HASH).catch(() => {})
        return res.status(401).json({
          success: false,
          message: genericInvalidMessage,
        })
      }

      const validPassword = await bcrypt.compare(password, user.passwordHash)
      if (!validPassword) {
        return res.status(401).json({
          success: false,
          message: genericInvalidMessage,
        })
      }

      if (user.verificationStatus === 'PENDING_EMAIL') {
        return res.status(403).json({
          success: false,
          code: 'EMAIL_NOT_VERIFIED',
          message: 'Please verify your email address before logging in.',
        })
      }

      if (!user.isActive) {
        return res.status(401).json({
          success: false,
          message: genericInvalidMessage,
        })
      }

      if (classified.type === 'phone' && (!user.phoneVerified || !user.phoneVerifiedAt)) {
        return res.status(403).json({
          success: false,
          code: 'PHONE_NOT_VERIFIED',
          message:
            'Your mobile number is not verified. Please sign in with your email or username.',
        })
      }

      user.lastLoginAt = new Date()
      await user.save()

      setSessionCookie(res, user, rememberMe)

      return res.status(200).json({
        success: true,
        message: 'Login successful!',
        user: user.toSafeJSON(),
      })
    } catch (err) {
      return next(err)
    }
  }
)

function createChannelOtpHandlers({
  fieldName,
  queryField,
  expiryMs,
  genericSendMessage,
  isConfiguredFn,
  unconfiguredMessage,
  unconfiguredCode,
  deliveryFailureMessage,
  sendFn,
  verifySuccessMessage,
  onVerified,
}) {
  const sendHandler = async (req, res, next) => {
    try {
      const lookupVal = req.validatedBody[queryField]

      if (!isConfiguredFn()) {
        return res.status(503).json({
          success: false,
          message: unconfiguredMessage,
        })
      }

      const genericResponse = {
        success: true,
        message: genericSendMessage,
        retryAfterSeconds: OTP_COOLDOWN_SECONDS,
      }

      const user = await User.findOne({ [queryField]: lookupVal }).select(`+${fieldName}.otpHash`)
      if (!user || !user.isActive || user.verificationStatus === 'PENDING_EMAIL') {
        const remainingSec = getUnknownCooldownRemaining(fieldName, lookupVal)
        if (remainingSec > 0) {
          return res.status(429).json({
            success: false,
            message: `Please wait ${remainingSec}s before requesting another OTP.`,
            retryAfterSeconds: remainingSec,
          })
        }
        recordUnknownCooldown(fieldName, lookupVal)
        await equalizeOtpTiming()
        return res.status(200).json(genericResponse)
      }

      const remainingSec = getCooldownRemainingSeconds(user[fieldName])
      if (remainingSec > 0) {
        return res.status(429).json({
          success: false,
          message: `Please wait ${remainingSec}s before requesting another OTP.`,
          retryAfterSeconds: remainingSec,
        })
      }

      const prevRecord = user[fieldName] ? user[fieldName].toObject?.() || { ...user[fieldName] } : undefined
      const { otp, record } = await generateOtpRecord(Date.now(), expiryMs)
      user[fieldName] = record
      await user.save()

      try {
        await sendFn(user, otp)
      } catch (deliveryErr) {
        user[fieldName] = prevRecord
        await user.save().catch(() => {})
        if (deliveryErr && deliveryErr.code === unconfiguredCode) {
          return res.status(503).json({
            success: false,
            message: deliveryErr.message,
          })
        }
        return res.status(502).json({
          success: false,
          message: deliveryFailureMessage,
        })
      }

      return res.status(200).json(genericResponse)
    } catch (err) {
      return next(err)
    }
  }

  const verifyHandler = async (req, res, next) => {
    try {
      const lookupVal = req.validatedBody[queryField]
      const { otp } = req.validatedBody

      const user = await User.findOne({ [queryField]: lookupVal }).select(`+${fieldName}.otpHash`)
      if (!user || !user.isActive || user.verificationStatus === 'PENDING_EMAIL') {
        return res.status(400).json({
          success: false,
          message: 'Invalid or expired verification code.',
        })
      }

      const result = await verifyUserOtpField(user, fieldName, otp)
      if (!result.ok) {
        return res.status(result.status).json({
          success: false,
          message: result.message,
        })
      }

      user.lastLoginAt = new Date()
      onVerified(user)
      await user.save()

      setSessionCookie(res, user, false)

      return res.status(200).json({
        success: true,
        message: verifySuccessMessage,
        user: user.toSafeJSON(),
      })
    } catch (err) {
      return next(err)
    }
  }

  return { sendHandler, verifyHandler }
}

const emailOtpHandlers = createChannelOtpHandlers({
  fieldName: 'emailLoginOtp',
  queryField: 'email',
  expiryMs: OTP_EXPIRY_MS,
  genericSendMessage: 'If an eligible account exists for this email, a verification code has been sent.',
  isConfiguredFn: isSmtpConfigured,
  unconfiguredMessage: 'Email OTP delivery is not configured yet. Please configure SMTP credentials in backend .env.',
  unconfiguredCode: 'SMTP_NOT_CONFIGURED',
  deliveryFailureMessage: 'Unable to send verification email right now. Please try again later.',
  sendFn: (user, otp) => sendEmailLoginOtpEmail({ to: user.email, otp, name: user.name }),
  verifySuccessMessage: 'Login successful!',
  onVerified: (user) => {
    if (!user.emailVerifiedAt) {
      user.emailVerifiedAt = new Date()
    }
  },
})

const mobileOtpHandlers = createChannelOtpHandlers({
  fieldName: 'mobileOtp',
  queryField: 'phone',
  expiryMs: MOBILE_OTP_EXPIRY_MS,
  genericSendMessage: 'If an eligible account exists for this mobile number, a verification code has been sent.',
  isConfiguredFn: isSmsConfigured,
  unconfiguredMessage: 'SMS OTP delivery is not configured yet. Please configure MSG91 credentials in backend .env.',
  unconfiguredCode: 'SMS_NOT_CONFIGURED',
  deliveryFailureMessage: 'Unable to send verification SMS right now. Please try again later.',
  sendFn: (user, otp) => sendSmsOtp({ phone: user.phone, otp, expiryMinutes: 5 }),
  verifySuccessMessage: 'Mobile number verified and signed in successfully.',
  onVerified: (user) => {
    user.phoneVerified = true
    user.phoneVerifiedAt = new Date()
  },
})

router.post(
  '/email/send-otp',
  otpLimiter,
  requireDatabase,
  validateBody(emailLoginSendSchema),
  emailOtpHandlers.sendHandler
)

router.post(
  '/email/verify-otp',
  otpLimiter,
  requireDatabase,
  validateBody(emailLoginVerifySchema),
  emailOtpHandlers.verifyHandler
)

router.post(
  '/mobile/send-otp',
  otpLimiter,
  requireMobileLoginEnabled,
  requireDatabase,
  validateBody(mobileOtpSendSchema),
  mobileOtpHandlers.sendHandler
)

router.post(
  '/mobile/verify-otp',
  otpLimiter,
  requireMobileLoginEnabled,
  requireDatabase,
  validateBody(mobileOtpVerifySchema),
  mobileOtpHandlers.verifyHandler
)

router.post('/logout', async (req, res) => {
  try {
    const token = extractSessionToken(req)
    if (token) {
      const decoded = verifySessionJwt(token)
      if (decoded && decoded.sub) {
        await User.updateOne({ _id: decoded.sub }, { $inc: { tokenVersion: 1 } }).catch(() => {})
      }
    }
  } catch {
    // Always clear client cookies even if token was already expired/invalid
  }
  clearSessionCookie(res)
  clearResetGrantCookie(res)
  clearCsrfCookie(res)
  return res.status(200).json({
    success: true,
    message: 'Logged out successfully.',
  })
})

router.get('/me', requireDatabase, requireAuth, (req, res) => {
  return res.status(200).json({
    success: true,
    user: req.user.toSafeJSON(),
  })
})

router.post(
  '/password/forgot',
  otpLimiter,
  requireDatabase,
  validateBody(forgotPasswordSchema),
  async (req, res, next) => {
    try {
      const { email } = req.validatedBody

      if (!isSmtpConfigured()) {
        return res.status(503).json({
          success: false,
          message: 'Email OTP delivery is not configured yet. Please configure SMTP credentials in backend .env.',
        })
      }

      const genericForgotResponse = {
        success: true,
        message: 'If an eligible account exists for this email, a verification code has been sent.',
        retryAfterSeconds: OTP_COOLDOWN_SECONDS,
      }

      const user = await User.findOne({ email })
      if (!user || !user.isActive) {
        const remainingSec = getUnknownCooldownRemaining('password_reset', email)
        if (remainingSec > 0) {
          return res.status(429).json({
            success: false,
            message: `Please wait ${remainingSec}s before requesting another OTP.`,
            retryAfterSeconds: remainingSec,
          })
        }
        recordUnknownCooldown('password_reset', email)
        await equalizeOtpTiming()
        return res.status(200).json(genericForgotResponse)
      }

      const remainingSec = getCooldownRemainingSeconds(user.passwordResetOtp)
      if (remainingSec > 0) {
        return res.status(429).json({
          success: false,
          message: `Please wait ${remainingSec}s before requesting another OTP.`,
          retryAfterSeconds: remainingSec,
        })
      }

      const { otp, record } = await generateOtpRecord()
      user.passwordResetOtp = record
      await user.save()

      try {
        await sendOtpEmail({ to: user.email, otp, name: user.name })
      } catch (mailErr) {
        user.passwordResetOtp = undefined
        await user.save().catch(() => {})
        if (mailErr && mailErr.code === 'SMTP_NOT_CONFIGURED') {
          return res.status(503).json({
            success: false,
            message: mailErr.message,
          })
        }
        return res.status(502).json({
          success: false,
          message: 'Unable to send verification email right now. Please try again later.',
        })
      }

      return res.status(200).json(genericForgotResponse)
    } catch (err) {
      return next(err)
    }
  }
)

router.post(
  '/password/verify-otp',
  otpLimiter,
  requireDatabase,
  validateBody(verifyOtpSchema),
  async (req, res, next) => {
    try {
      const { email, otp } = req.validatedBody

      const user = await User.findOne({ email }).select('+passwordResetOtp.otpHash')
      if (!user || !user.isActive) {
        return res.status(400).json({
          success: false,
          message: 'Invalid or expired verification code.',
        })
      }

      const result = await verifyUserOtpField(user, 'passwordResetOtp', otp)
      if (!result.ok) {
        return res.status(result.status).json({
          success: false,
          message: result.message,
        })
      }

      setResetGrantCookie(res, user)

      return res.status(200).json({
        success: true,
        message: 'OTP verified successfully.',
      })
    } catch (err) {
      return next(err)
    }
  }
)

router.post(
  '/password/reset',
  authLimiter,
  requireDatabase,
  validateBody(resetPasswordSchema),
  async (req, res, next) => {
    try {
      const grantToken = req.cookies?.[RESET_GRANT_COOKIE]
      if (!grantToken) {
        return res.status(401).json({
          success: false,
          message: 'Please verify your OTP before resetting your password.',
        })
      }

      let decoded
      try {
        decoded = verifyResetGrantToken(grantToken)
      } catch {
        return res.status(401).json({
          success: false,
          message: 'Password reset authorization expired. Please verify your OTP again.',
        })
      }

      if (!decoded) {
        return res.status(401).json({
          success: false,
          message: 'Invalid password reset authorization.',
        })
      }

      const { newPassword } = req.validatedBody

      const user = await User.findById(decoded.sub).select('+passwordHash')
      if (!user || !user.isActive) {
        return res.status(401).json({
          success: false,
          message: 'Please register or login first.',
        })
      }

      const grantTv = typeof decoded.tv === 'number' ? decoded.tv : 0
      const currentTv = Number.isInteger(user.tokenVersion) ? user.tokenVersion : 0
      if (grantTv !== currentTv) {
        return res.status(401).json({
          success: false,
          message: 'Password reset authorization is no longer valid. Please verify your OTP again.',
        })
      }

      user.passwordHash = await bcrypt.hash(newPassword, 12)
      user.passwordResetOtp = undefined
      user.tokenVersion = currentTv + 1
      await user.save()

      clearResetGrantCookie(res)
      clearSessionCookie(res)
      clearCsrfCookie(res)

      await Notification.create({
        user: user._id,
        type: 'SECURITY',
        title: 'Password updated',
        message: 'Your GHOOMI account password was reset.',
      }).catch(() => {})

      return res.status(200).json({
        success: true,
        message: 'Password updated successfully.',
      })
    } catch (err) {
      return next(err)
    }
  }
)

router.get('/oauth/google', authLimiter, (_req, res) => {
  clearOAuthModeCookie(res)
  if (!isGoogleOAuthConfigured()) {
    return res.redirect(
      302,
      buildFrontendRedirectUrl({
        status: 'error',
        message: 'Google authentication is not configured yet on this server.',
      })
    )
  }
  const state = generateOAuthState()
  setOAuthStateCookie(res, state)
  return res.redirect(302, buildGoogleAuthorizationUrl({ state }))
})

router.post('/oauth/google/start', authLimiter, (req, res) => {
  const mode = req.body && req.body.mode === 'popup' ? 'popup' : 'redirect'
  if (isGoogleOAuthConfigured()) {
    const state = generateOAuthState()
    setOAuthStateCookie(res, state)
    if (mode === 'popup') {
      setOAuthModeCookie(res, 'popup')
    } else {
      clearOAuthModeCookie(res)
    }
    return res.status(200).json({
      success: true,
      authorizationUrl: buildGoogleAuthorizationUrl({ state }),
    })
  }

  if (env.googleOAuthAuthorizationUrl) {
    return res.status(200).json({
      success: true,
      authorizationUrl: env.googleOAuthAuthorizationUrl,
    })
  }

  return res.status(503).json({
    success: false,
    message: 'Google authentication is not configured yet on this server.',
  })
})

router.get('/oauth/google/callback', authLimiter, requireDatabase, async (req, res) => {
  const expectedState = req.cookies ? req.cookies[OAUTH_STATE_COOKIE] : ''
  const oauthMode = req.cookies && req.cookies[OAUTH_MODE_COOKIE] === 'popup' ? 'popup' : 'redirect'
  clearOAuthStateCookie(res)
  clearOAuthModeCookie(res)

  if (!isGoogleOAuthConfigured()) {
    return res.redirect(
      302,
      buildFrontendRedirectUrl({
        status: 'error',
        message: 'Google authentication is not configured yet on this server.',
        mode: oauthMode,
      })
    )
  }

  if (req.query.error) {
    return res.redirect(
      302,
      buildFrontendRedirectUrl({
        status: 'error',
        message: 'Google authentication was cancelled or denied.',
        mode: oauthMode,
      })
    )
  }

  const code = typeof req.query.code === 'string' ? req.query.code.trim() : ''
  const receivedState = typeof req.query.state === 'string' ? req.query.state : ''

  if (!isStateValid(receivedState, expectedState) || !code) {
    return res.redirect(
      302,
      buildFrontendRedirectUrl({
        status: 'error',
        message: 'Invalid or expired Google authentication state. Please try again.',
        mode: oauthMode,
      })
    )
  }

  try {
    const tokenData = await exchangeCodeForTokens({ code })
    const googleProfile = await fetchGoogleUserInfo({ accessToken: tokenData.access_token })
    const user = await processGoogleOAuthUser(googleProfile)

    setSessionCookie(res, user, false)
    return res.redirect(302, buildFrontendRedirectUrl({ status: 'success', mode: oauthMode }))
  } catch (err) {
    const allowedCodes = new Set([
      'ACCOUNT_DISABLED',
      'OAUTH_TOKEN_EXCHANGE_FAILED',
      'OAUTH_USERINFO_FAILED',
      'OAUTH_EMAIL_MISSING',
      'OAUTH_EMAIL_UNVERIFIED',
      'OAUTH_SUB_MISSING',
      'OAUTH_SUBJECT_MISMATCH',
    ])
    const safeMessage =
      err && allowedCodes.has(err.code)
        ? err.message
        : 'Unable to complete Google sign-in. Please try again.'

    if (env.nodeEnv !== 'test') {
      console.warn('[OAUTH] Google OAuth2 callback failed:', err?.code || 'OAUTH_ERROR')
    }

    return res.redirect(
      302,
      buildFrontendRedirectUrl({
        status: 'error',
        message: safeMessage,
        mode: oauthMode,
      })
    )
  }
})

router.generateOtpRecord = generateOtpRecord
router.getCooldownRemainingSeconds = getCooldownRemainingSeconds
router.verifyUserOtpField = verifyUserOtpField
router.OTP_EXPIRY_MS = OTP_EXPIRY_MS
router.MOBILE_OTP_EXPIRY_MS = MOBILE_OTP_EXPIRY_MS
router.OTP_COOLDOWN_SECONDS = OTP_COOLDOWN_SECONDS

module.exports = router
