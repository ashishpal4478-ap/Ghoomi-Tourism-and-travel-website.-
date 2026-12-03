const crypto = require('crypto')
const express = require('express')
const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')

const env = require('../config/env')
const User = require('../models/User')
const Notification = require('../models/Notification')
const { requireDatabase } = require('../middleware/dbReady')
const {
  RESET_GRANT_COOKIE,
  setSessionCookie,
  clearSessionCookie,
  setResetGrantCookie,
  clearResetGrantCookie,
  requireAuth,
} = require('../middleware/auth')
const { authLimiter, otpLimiter } = require('../middleware/rateLimiters')
const {
  normalizeEmail,
  isValidEmail,
  normalizePhone,
  passwordStrengthError,
  sanitizeText,
} = require('../utils/normalize')
const { isSmtpConfigured, sendOtpEmail } = require('../utils/mailer')

const router = express.Router()

const ALLOWED_BUSINESS_CATEGORIES = new Set(['hotels', 'restaurants', 'tours'])

router.post('/register', authLimiter, requireDatabase, async (req, res, next) => {
  try {
    const body = req.body || {}
    const name = sanitizeText(body.name, 120)
    const email = normalizeEmail(body.email)
    const phone = normalizePhone(body.phone)
    const password = typeof body.password === 'string' ? body.password : ''
    const accountType = body.accountType === 'partner_application' ? 'partner_application' : 'traveller'

    if (!name || name.length < 2 || !isValidEmail(email) || !phone) {
      return res.status(400).json({
        success: false,
        message: 'Invalid information. Please check your details.',
      })
    }

    const pwError = passwordStrengthError(password)
    if (pwError) {
      return res.status(400).json({
        success: false,
        message: pwError,
      })
    }

    let businessCategories
    let businessDetails
    if (accountType === 'partner_application') {
      const rawCategories = Array.isArray(body.businessCategories) ? body.businessCategories : []
      businessCategories = rawCategories.filter((c) => ALLOWED_BUSINESS_CATEGORIES.has(c))
      const rawDetails = body.businessDetails && typeof body.businessDetails === 'object' ? body.businessDetails : {}
      const businessName = sanitizeText(rawDetails.businessName, 150)
      const businessType = sanitizeText(rawDetails.businessType, 120)
      const city = sanitizeText(rawDetails.city, 100)

      if (businessCategories.length === 0 || !businessName || !businessType || !city) {
        return res.status(400).json({
          success: false,
          message: 'Invalid information. Please check your details.',
        })
      }
      businessDetails = { businessName, businessType, city }
    }

    // Explicit duplicate check on normalized email and phone
    const existing = await User.findOne({ $or: [{ email }, { phone }] }).select('_id email phone')
    if (existing) {
      return res.status(409).json({
        success: false,
        message: 'You are already registered. Please login.',
      })
    }

    const passwordHash = await bcrypt.hash(password, 12)

    const user = new User({
      name,
      email,
      phone,
      passwordHash,
      accountType,
      // Partner application never grants administrator privileges
      role: accountType === 'partner_application' ? 'PARTNER_APPLICANT' : 'USER',
      businessCategories,
      businessDetails,
      isActive: true,
    })

    await user.save()

    await Notification.create({
      user: user._id,
      type: 'ACCOUNT',
      title: 'Welcome to GHOOMI',
      message:
        accountType === 'partner_application'
          ? 'Your partner application account was created and is pending review.'
          : 'Your GHOOMI traveller account was created successfully.',
    }).catch(() => {})

    setSessionCookie(res, user, false)

    return res.status(201).json({
      success: true,
      message: 'Registration successful!',
      user: user.toSafeJSON(),
    })
  } catch (err) {
    if (err && err.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'You are already registered. Please login.',
      })
    }
    return next(err)
  }
})

router.post('/login', authLimiter, requireDatabase, async (req, res, next) => {
  try {
    const body = req.body || {}
    const email = normalizeEmail(body.email)
    const password = typeof body.password === 'string' ? body.password : ''
    const rememberMe = Boolean(body.rememberMe)

    if (!isValidEmail(email) || !password) {
      return res.status(400).json({
        success: false,
        message: 'Invalid email or password.',
      })
    }

    const user = await User.findOne({ email }).select('+passwordHash')
    if (!user || !user.isActive) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.',
      })
    }

    const validPassword = await bcrypt.compare(password, user.passwordHash)
    if (!validPassword) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.',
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
})

router.post('/logout', (_req, res) => {
  clearSessionCookie(res)
  clearResetGrantCookie(res)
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

router.post('/password/forgot', otpLimiter, requireDatabase, async (req, res, next) => {
  try {
    const email = normalizeEmail(req.body?.email)
    if (!isValidEmail(email)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid information. Please check your details.',
      })
    }

    if (!isSmtpConfigured()) {
      return res.status(503).json({
        success: false,
        message: 'Email OTP delivery is not configured yet. Please configure SMTP credentials in backend .env.',
      })
    }

    const user = await User.findOne({ email })
    if (!user || !user.isActive) {
      return res.status(200).json({
        success: true,
        message: 'If an eligible account exists for this email, a verification code has been sent.',
        retryAfterSeconds: 60,
      })
    }

    const now = Date.now()
    const lastSent = user.passwordResetOtp?.lastSentAt ? new Date(user.passwordResetOtp.lastSentAt).getTime() : 0
    const elapsedSec = Math.floor((now - lastSent) / 1000)
    if (lastSent && elapsedSec < 60) {
      const retryAfterSeconds = 60 - elapsedSec
      return res.status(429).json({
        success: false,
        message: `Please wait ${retryAfterSeconds}s before requesting another OTP.`,
        retryAfterSeconds,
      })
    }

    const otp = String(crypto.randomInt(100000, 1000000))
    const otpHash = await bcrypt.hash(otp, 10)

    user.passwordResetOtp = {
      otpHash,
      expiresAt: new Date(now + 10 * 60 * 1000),
      attempts: 0,
      used: false,
      lastSentAt: new Date(now),
    }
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

    return res.status(200).json({
      success: true,
      message: 'Verification code sent to your email address.',
      retryAfterSeconds: 60,
    })
  } catch (err) {
    return next(err)
  }
})

router.post('/password/verify-otp', otpLimiter, requireDatabase, async (req, res, next) => {
  try {
    const email = normalizeEmail(req.body?.email)
    const otp = typeof req.body?.otp === 'string' ? req.body.otp.trim() : ''

    if (!isValidEmail(email) || !/^\d{6}$/.test(otp)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid information. Please check your details.',
      })
    }

    const user = await User.findOne({ email }).select('+passwordResetOtp.otpHash')
    const record = user?.passwordResetOtp

    if (!user || !user.isActive || !record || !record.otpHash || record.used) {
      return res.status(400).json({
        success: false,
        message: 'Invalid or expired verification code.',
      })
    }

    if (!record.expiresAt || new Date(record.expiresAt).getTime() <= Date.now()) {
      return res.status(400).json({
        success: false,
        message: 'Verification code has expired. Please request a new OTP.',
      })
    }

    if ((record.attempts || 0) >= 5) {
      return res.status(429).json({
        success: false,
        message: 'Too many invalid OTP attempts. Please request a new OTP.',
      })
    }

    const matches = await bcrypt.compare(otp, record.otpHash)
    if (!matches) {
      user.passwordResetOtp.attempts = (record.attempts || 0) + 1
      await user.save()
      return res.status(400).json({
        success: false,
        message: 'Invalid or expired verification code.',
      })
    }

    user.passwordResetOtp.used = true
    await user.save()

    setResetGrantCookie(res, user)

    return res.status(200).json({
      success: true,
      message: 'OTP verified successfully.',
    })
  } catch (err) {
    return next(err)
  }
})

router.post('/password/reset', authLimiter, requireDatabase, async (req, res, next) => {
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
      decoded = jwt.verify(grantToken, env.resetTokenSecret || env.jwtSecret)
    } catch {
      return res.status(401).json({
        success: false,
        message: 'Password reset authorization expired. Please verify your OTP again.',
      })
    }

    if (!decoded || decoded.type !== 'password_reset_grant' || !decoded.sub) {
      return res.status(401).json({
        success: false,
        message: 'Invalid password reset authorization.',
      })
    }

    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : ''
    const pwError = passwordStrengthError(newPassword)
    if (pwError) {
      return res.status(400).json({
        success: false,
        message: pwError,
      })
    }

    const user = await User.findById(decoded.sub).select('+passwordHash')
    if (!user || !user.isActive) {
      return res.status(401).json({
        success: false,
        message: 'Please register or login first.',
      })
    }

    user.passwordHash = await bcrypt.hash(newPassword, 12)
    user.passwordResetOtp = undefined
    await user.save()

    clearResetGrantCookie(res)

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
})

router.post('/oauth/google/start', authLimiter, (_req, res) => {
  if (!env.googleOAuthAuthorizationUrl) {
    return res.status(503).json({
      success: false,
      message: 'Google authentication is not configured yet on this server.',
    })
  }
  return res.status(200).json({
    success: true,
    authorizationUrl: env.googleOAuthAuthorizationUrl,
  })
})

module.exports = router
