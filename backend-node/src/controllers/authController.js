const bcrypt = require('bcryptjs')

const env = require('../config/env')
const User = require('../models/User')
const Notification = require('../models/Notification')
const {
  RESET_GRANT_COOKIE,
  OAUTH_STATE_COOKIE,
  OAUTH_MODE_COOKIE,
  setSessionCookie,
  clearSessionCookie,
  setMfaChallengeCookie,
  clearMfaChallengeCookie,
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
} = require('../middleware/auth')
const { isSmtpConfigured, sendOtpEmail, sendSignupOtpEmail, sendEmailLoginOtpEmail } = require('../utils/mailer')
const { isSmsConfigured, sendSmsOtp } = require('../utils/smsProvider')
const {
  normalizeUsername,
  usernameValidationError,
  classifyLoginIdentifier,
} = require('../utils/normalize')
const { sendSuccess, sendError } = require('../utils/apiResponse')
const {
  OTP_EXPIRY_MS,
  MOBILE_OTP_EXPIRY_MS,
  OTP_COOLDOWN_SECONDS,
  getUnknownCooldownRemaining,
  recordUnknownCooldown,
  equalizeOtpTiming,
  generateOtpRecord,
  verifyUserOtpField,
  dispatchUserOtp,
} = require('../services/otpService')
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

const ALLOWED_BUSINESS_CATEGORIES = new Set(['hotels', 'restaurants', 'tours'])
const DUMMY_PASSWORD_HASH = '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy'

function isMobilePasswordLoginReady() {
  if (!env.mobileLoginEnabled) return false
  return env.nodeEnv === 'test' || isSmsConfigured()
}

function requireMobileLoginEnabled(_req, res, next) {
  if (!env.mobileLoginEnabled) {
    return sendError(
      res,
      403,
      'Mobile number login is currently disabled until SMS OTP provider credentials are configured. Please sign in with your email or username.',
      { code: 'MOBILE_LOGIN_DISABLED' }
    )
  }
  return next()
}

function initCsrf(_req, res) {
  setCsrfCookie(res)
  return sendSuccess(res, 200, { message: 'CSRF token initialized.' })
}

async function checkUsername(req, res, next) {
  try {
    const rawUsername = typeof req.query.username === 'string' ? req.query.username : ''
    const formatError = usernameValidationError(rawUsername)
    if (formatError) {
      return sendError(res, 400, formatError, { code: 'INVALID_USERNAME' })
    }

    const username = normalizeUsername(rawUsername)
    const existing = await User.findOne({ username })
      .collation({ locale: 'en', strength: 2 })
      .select('_id')
      .lean()

    return sendSuccess(res, 200, {
      username,
      available: !existing,
    })
  } catch (err) {
    return next(err)
  }
}

async function register(req, res, next) {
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
        return sendError(res, 400, 'Invalid information. Please check your details.')
      }
      businessDetails = { businessName, businessType, city }
    }

    if (username) {
      const existingUsername = await User.findOne({ username })
        .collation({ locale: 'en', strength: 2 })
        .select('_id')
        .lean()
      if (existingUsername) {
        return sendError(res, 409, 'This username is already taken. Please choose another.', {
          code: 'USERNAME_TAKEN',
        })
      }
    }

    const existing = await User.findOne({ $or: [{ email }, { phone }] }).select('_id')
    if (existing) {
      return sendError(res, 409, 'You are already registered. Please login.')
    }

    if (!isSmtpConfigured()) {
      return sendError(
        res,
        503,
        'Email OTP delivery is not configured yet. Please configure SMTP credentials in backend .env.'
      )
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
        return sendError(res, 503, mailErr.message)
      }
      return sendError(res, 502, 'Unable to send verification email right now. Please try again later.')
    }

    return sendSuccess(res, 201, {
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
        return sendError(res, 409, 'This username is already taken. Please choose another.', {
          code: 'USERNAME_TAKEN',
        })
      }
      return sendError(res, 409, 'You are already registered. Please login.')
    }
    return next(err)
  }
}

async function verifySignupOtp(req, res, next) {
  try {
    const { email, otp } = req.validatedBody

    const user = await User.findOne({ email }).select('+signupOtp.otpHash')
    if (!user || user.isActive || user.verificationStatus !== 'PENDING_EMAIL') {
      return sendError(res, 400, 'Invalid or expired verification code.')
    }

    const result = await verifyUserOtpField(user, 'signupOtp', otp)
    if (!result.ok) {
      return sendError(res, result.status, result.message)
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

    return sendSuccess(res, 200, {
      message: 'Email verified successfully. You can now sign in.',
      user: user.toSafeJSON(),
    })
  } catch (err) {
    return next(err)
  }
}

async function resendSignupOtp(req, res, next) {
  try {
    const { email } = req.validatedBody

    if (!isSmtpConfigured()) {
      return sendError(
        res,
        503,
        'Email OTP delivery is not configured yet. Please configure SMTP credentials in backend .env.'
      )
    }

    const genericSuccess = {
      message: 'If an eligible pending registration exists for this email, a verification code has been sent.',
      retryAfterSeconds: OTP_COOLDOWN_SECONDS,
    }

    const user = await User.findOne({ email }).select('+signupOtp.otpHash')
    if (!user || user.isActive || user.verificationStatus !== 'PENDING_EMAIL') {
      const remainingSec = getUnknownCooldownRemaining('signup_resend', email)
      if (remainingSec > 0) {
        return sendError(res, 429, `Please wait ${remainingSec}s before requesting another OTP.`, {
          retryAfterSeconds: remainingSec,
        })
      }
      recordUnknownCooldown('signup_resend', email)
      await equalizeOtpTiming()
      return sendSuccess(res, 200, genericSuccess)
    }

    const delivery = await dispatchUserOtp({
      user,
      fieldName: 'signupOtp',
      expiryMs: OTP_EXPIRY_MS,
      sendFn: (u, otp) => sendSignupOtpEmail({ to: u.email, otp, name: u.name }),
      unconfiguredCode: 'SMTP_NOT_CONFIGURED',
      deliveryFailureMessage: 'Unable to send verification email right now. Please try again later.',
    })
    if (!delivery.ok) {
      return res.status(delivery.status).json(delivery.body)
    }

    return sendSuccess(res, 200, genericSuccess)
  } catch (err) {
    return next(err)
  }
}

async function login(req, res, next) {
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
      return sendError(res, 401, genericInvalidMessage)
    }

    if (classified.type === 'phone' && !isMobilePasswordLoginReady()) {
      return sendError(
        res,
        403,
        'Mobile number login is currently disabled until SMS OTP provider credentials are configured. Please sign in with your email or username.',
        { code: 'MOBILE_LOGIN_DISABLED' }
      )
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
      return sendError(res, 401, genericInvalidMessage)
    }

    const validPassword = await bcrypt.compare(password, user.passwordHash)
    if (!validPassword) {
      return sendError(res, 401, genericInvalidMessage)
    }

    if (user.verificationStatus === 'PENDING_EMAIL') {
      return sendError(res, 403, 'Please verify your email address before logging in.', {
        code: 'EMAIL_NOT_VERIFIED',
      })
    }

    if (!user.isActive) {
      return sendError(res, 401, genericInvalidMessage)
    }

    if (classified.type === 'phone' && (!user.phoneVerified || !user.phoneVerifiedAt)) {
      return sendError(
        res,
        403,
        'Your mobile number is not verified. Please sign in with your email or username.',
        { code: 'PHONE_NOT_VERIFIED' }
      )
    }

    if (user.mfa && user.mfa.enabled) {
      setMfaChallengeCookie(res, user, rememberMe)
      return sendSuccess(res, 200, {
        message: 'Two-factor authentication code required.',
        mfaRequired: true,
      })
    }

    user.lastLoginAt = new Date()
    await user.save()

    setSessionCookie(res, user, rememberMe, { mfaVerified: false })

    return sendSuccess(res, 200, {
      message: 'Login successful!',
      user: user.toSafeJSON(),
    })
  } catch (err) {
    return next(err)
  }
}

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
        return sendError(res, 503, unconfiguredMessage)
      }

      const genericResponse = {
        message: genericSendMessage,
        retryAfterSeconds: OTP_COOLDOWN_SECONDS,
      }

      const user = await User.findOne({ [queryField]: lookupVal }).select(`+${fieldName}.otpHash`)
      if (!user || !user.isActive || user.verificationStatus === 'PENDING_EMAIL') {
        const remainingSec = getUnknownCooldownRemaining(fieldName, lookupVal)
        if (remainingSec > 0) {
          return sendError(res, 429, `Please wait ${remainingSec}s before requesting another OTP.`, {
            retryAfterSeconds: remainingSec,
          })
        }
        recordUnknownCooldown(fieldName, lookupVal)
        await equalizeOtpTiming()
        return sendSuccess(res, 200, genericResponse)
      }

      const delivery = await dispatchUserOtp({
        user,
        fieldName,
        expiryMs,
        sendFn,
        unconfiguredCode,
        deliveryFailureMessage,
      })
      if (!delivery.ok) {
        return res.status(delivery.status).json(delivery.body)
      }

      return sendSuccess(res, 200, genericResponse)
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
        return sendError(res, 400, 'Invalid or expired verification code.')
      }

      const result = await verifyUserOtpField(user, fieldName, otp)
      if (!result.ok) {
        return sendError(res, result.status, result.message)
      }

      onVerified(user)
      if (user.mfa && user.mfa.enabled) {
        await user.save()
        setMfaChallengeCookie(res, user, false)
        return sendSuccess(res, 200, {
          message: 'Two-factor authentication code required.',
          mfaRequired: true,
        })
      }

      user.lastLoginAt = new Date()
      await user.save()

      setSessionCookie(res, user, false, { mfaVerified: false })

      return sendSuccess(res, 200, {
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

async function logout(req, res) {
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
  clearMfaChallengeCookie(res)
  clearResetGrantCookie(res)
  clearCsrfCookie(res)
  return sendSuccess(res, 200, { message: 'Logged out successfully.' })
}

function getCurrentUser(req, res) {
  return sendSuccess(res, 200, { user: req.user.toSafeJSON() })
}

async function forgotPassword(req, res, next) {
  try {
    const { email } = req.validatedBody

    if (!isSmtpConfigured()) {
      return sendError(
        res,
        503,
        'Email OTP delivery is not configured yet. Please configure SMTP credentials in backend .env.'
      )
    }

    const genericForgotResponse = {
      message: 'If an eligible account exists for this email, a verification code has been sent.',
      retryAfterSeconds: OTP_COOLDOWN_SECONDS,
    }

    const user = await User.findOne({ email })
    if (!user || !user.isActive) {
      const remainingSec = getUnknownCooldownRemaining('password_reset', email)
      if (remainingSec > 0) {
        return sendError(res, 429, `Please wait ${remainingSec}s before requesting another OTP.`, {
          retryAfterSeconds: remainingSec,
        })
      }
      recordUnknownCooldown('password_reset', email)
      await equalizeOtpTiming()
      return sendSuccess(res, 200, genericForgotResponse)
    }

    const delivery = await dispatchUserOtp({
      user,
      fieldName: 'passwordResetOtp',
      expiryMs: OTP_EXPIRY_MS,
      sendFn: (u, otp) => sendOtpEmail({ to: u.email, otp, name: u.name }),
      unconfiguredCode: 'SMTP_NOT_CONFIGURED',
      deliveryFailureMessage: 'Unable to send verification email right now. Please try again later.',
    })
    if (!delivery.ok) {
      return res.status(delivery.status).json(delivery.body)
    }

    return sendSuccess(res, 200, genericForgotResponse)
  } catch (err) {
    return next(err)
  }
}

async function verifyPasswordResetOtp(req, res, next) {
  try {
    const { email, otp } = req.validatedBody

    const user = await User.findOne({ email }).select('+passwordResetOtp.otpHash')
    if (!user || !user.isActive) {
      return sendError(res, 400, 'Invalid or expired verification code.')
    }

    const result = await verifyUserOtpField(user, 'passwordResetOtp', otp)
    if (!result.ok) {
      return sendError(res, result.status, result.message)
    }

    setResetGrantCookie(res, user)
    return sendSuccess(res, 200, { message: 'OTP verified successfully.' })
  } catch (err) {
    return next(err)
  }
}

async function resetPassword(req, res, next) {
  try {
    const grantToken = req.cookies?.[RESET_GRANT_COOKIE]
    if (!grantToken) {
      return sendError(res, 401, 'Please verify your OTP before resetting your password.')
    }

    let decoded
    try {
      decoded = verifyResetGrantToken(grantToken)
    } catch {
      return sendError(res, 401, 'Password reset authorization expired. Please verify your OTP again.')
    }

    if (!decoded) {
      return sendError(res, 401, 'Invalid password reset authorization.')
    }

    const { newPassword } = req.validatedBody

    const user = await User.findById(decoded.sub).select('+passwordHash')
    if (!user || !user.isActive) {
      return sendError(res, 401, 'Please register or login first.')
    }

    const grantTv = typeof decoded.tv === 'number' ? decoded.tv : 0
    const currentTv = Number.isInteger(user.tokenVersion) ? user.tokenVersion : 0
    if (grantTv !== currentTv) {
      return sendError(res, 401, 'Password reset authorization is no longer valid. Please verify your OTP again.')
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

    return sendSuccess(res, 200, { message: 'Password updated successfully.' })
  } catch (err) {
    return next(err)
  }
}

function googleOAuthRedirect(_req, res) {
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
}

function googleOAuthStart(req, res) {
  const mode = req.body && req.body.mode === 'popup' ? 'popup' : 'redirect'
  if (isGoogleOAuthConfigured()) {
    const state = generateOAuthState()
    setOAuthStateCookie(res, state)
    if (mode === 'popup') {
      setOAuthModeCookie(res, 'popup')
    } else {
      clearOAuthModeCookie(res)
    }
    return sendSuccess(res, 200, {
      authorizationUrl: buildGoogleAuthorizationUrl({ state }),
    })
  }

  if (env.googleOAuthAuthorizationUrl) {
    return sendSuccess(res, 200, {
      authorizationUrl: env.googleOAuthAuthorizationUrl,
    })
  }

  return sendError(res, 503, 'Google authentication is not configured yet on this server.')
}

async function googleOAuthCallback(req, res) {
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

    if (user.mfa && user.mfa.enabled) {
      setMfaChallengeCookie(res, user, false)
      return res.redirect(
        302,
        buildFrontendRedirectUrl({
          status: 'mfa_required',
          message: 'Two-factor authentication verification required.',
          mode: oauthMode,
        })
      )
    }

    setSessionCookie(res, user, false, { mfaVerified: false })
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
}

module.exports = {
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
}
