const bcrypt = require('bcryptjs')
const User = require('../models/User')
const Notification = require('../models/Notification')
const { setSessionCookie } = require('../middleware/auth')
const { isSmtpConfigured, sendEmailChangeOtpEmail, sendEmailChangeStepUpOtpEmail } = require('../utils/mailer')
const { isSmsConfigured, sendSmsOtp } = require('../utils/smsProvider')
const { sendSuccess, sendError, isValidObjectId } = require('../utils/apiResponse')
const {
  OTP_EXPIRY_MS,
  MOBILE_OTP_EXPIRY_MS,
  OTP_COOLDOWN_SECONDS,
  getCooldownRemainingSeconds,
  verifyUserOtpField,
  dispatchUserOtp,
} = require('../services/otpService')

const EMAIL_CHANGE_REAUTH_MAX_AGE_SEC = 5 * 60

function hasFreshStepUpSession(req) {
  const iat = req.authClaims && typeof req.authClaims.iat === 'number' ? req.authClaims.iat : 0
  if (!iat) return false
  return Math.floor(Date.now() / 1000) - iat <= EMAIL_CHANGE_REAUTH_MAX_AGE_SEC
}

function getProfile(req, res) {
  return sendSuccess(res, 200, { user: req.user.toSafeJSON() })
}

async function updateProfile(req, res, next) {
  try {
    const body = req.validatedBody
    const user = await User.findById(req.user._id)
    if (!user || !user.isActive) {
      return sendError(res, 401, 'Please register or login first.')
    }

    if (body.name !== undefined) {
      user.name = body.name
    }

    if (body.username !== undefined && body.username !== user.username) {
      const usernameTaken = await User.findOne({ username: body.username, _id: { $ne: user._id } })
        .collation({ locale: 'en', strength: 2 })
        .select('_id')
      if (usernameTaken) {
        return sendError(res, 409, 'This username is already taken. Please choose another.', {
          code: 'USERNAME_TAKEN',
        })
      }
      user.username = body.username
    }

    if (body.email !== undefined && body.email !== user.email) {
      return sendError(
        res,
        403,
        'Direct unverified email changes are disabled. Please verify your new email address via the email update verification flow.',
        { code: 'EMAIL_CHANGE_REQUIRES_VERIFICATION' }
      )
    }

    if (body.phone !== undefined && body.phone !== user.phone) {
      const phoneTaken = await User.findOne({ phone: body.phone, _id: { $ne: user._id } }).select('_id')
      if (phoneTaken) {
        return sendError(res, 409, 'This mobile number is already registered to another account.')
      }
      user.phone = body.phone
      user.phoneVerified = false
      user.phoneVerifiedAt = null
      user.mobileOtp = undefined
    }

    if (body.preferences) {
      const currentPrefs = user.preferences ? user.preferences.toObject?.() || { ...user.preferences } : {}
      const incoming = body.preferences
      for (const key of ['preferredCity', 'travelStyle', 'emergencyContactName', 'emergencyContactPhone']) {
        if (incoming[key] !== undefined) currentPrefs[key] = incoming[key]
      }
      currentPrefs.currency = 'INR'
      user.preferences = currentPrefs
    }

    if (body.businessDetails && user.accountType === 'partner_application') {
      const currentBiz = user.businessDetails ? user.businessDetails.toObject?.() || { ...user.businessDetails } : {}
      for (const key of ['businessName', 'businessType', 'city']) {
        if (body.businessDetails[key] !== undefined) currentBiz[key] = body.businessDetails[key]
      }
      user.businessDetails = currentBiz
    }

    await user.save()

    return sendSuccess(res, 200, {
      message: 'Data updated successfully!',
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
      return sendError(res, 409, 'Email or mobile number is already registered to another account.')
    }
    return next(err)
  }
}

async function sendEmailChangeChallenge(req, res, next) {
  try {
    if (!hasFreshStepUpSession(req)) {
      return sendError(
        res,
        401,
        'Please sign in again before verifying your existing email for an email change.',
        { code: 'STEPUP_REAUTH_REQUIRED' }
      )
    }

    const user = await User.findById(req.user._id).select('+emailChangeStepUpOtp.otpHash')
    if (!user || !user.isActive) {
      return sendError(res, 401, 'Please register or login first.')
    }

    if (!isSmtpConfigured()) {
      return sendError(
        res,
        503,
        'Email OTP delivery is not configured yet. Please configure SMTP credentials in backend .env.'
      )
    }

    const delivery = await dispatchUserOtp({
      user,
      fieldName: 'emailChangeStepUpOtp',
      expiryMs: OTP_EXPIRY_MS,
      sendFn: (u, otp) => sendEmailChangeStepUpOtpEmail({ to: u.email, otp, name: u.name }),
      unconfiguredCode: 'SMTP_NOT_CONFIGURED',
      deliveryFailureMessage: 'Unable to send verification email right now. Please try again later.',
    })
    if (!delivery.ok) {
      return res.status(delivery.status).json(delivery.body)
    }

    return sendSuccess(res, 200, {
      retryAfterSeconds: OTP_COOLDOWN_SECONDS,
      message: 'Step-up verification code sent to your current email address.',
    })
  } catch (err) {
    return next(err)
  }
}

async function requestEmailChange(req, res, next) {
  try {
    const { newEmail, currentPassword, stepUpOtp } = req.validatedBody
    const user = await User.findById(req.user._id).select(
      '+passwordHash +pendingEmailOtp.otpHash +emailChangeStepUpOtp.otpHash'
    )
    if (!user || !user.isActive) {
      return sendError(res, 401, 'Please register or login first.')
    }

    const providers = Array.isArray(user.authProviders) ? user.authProviders : ['local']
    if (providers.includes('local')) {
      if (!currentPassword || !(await bcrypt.compare(currentPassword, user.passwordHash))) {
        return sendError(res, 401, 'Current password verification is required before changing your email.', {
          code: 'STEPUP_PASSWORD_INVALID',
        })
      }
    } else {
      if (!hasFreshStepUpSession(req)) {
        return sendError(res, 401, 'Please sign in again with Google before requesting an email change.', {
          code: 'STEPUP_REAUTH_REQUIRED',
        })
      }
      if (!stepUpOtp) {
        return sendError(
          res,
          401,
          'Please verify your current email with a step-up OTP before requesting an email change.',
          { code: 'STEPUP_OTP_REQUIRED' }
        )
      }
      const stepUpResult = await verifyUserOtpField(user, 'emailChangeStepUpOtp', stepUpOtp)
      if (!stepUpResult.ok) {
        return sendError(res, stepUpResult.status, stepUpResult.message)
      }
      user.emailChangeStepUpOtp = undefined
    }

    if (newEmail === user.email) {
      return sendError(res, 400, 'New email address must be different from your current email.')
    }

    if (!isSmtpConfigured()) {
      return sendError(
        res,
        503,
        'Email OTP delivery is not configured yet. Please configure SMTP credentials in backend .env.'
      )
    }

    const remainingSec = getCooldownRemainingSeconds(user.pendingEmailOtp)
    if (remainingSec > 0) {
      return sendError(res, 429, `Please wait ${remainingSec}s before requesting another OTP.`, {
        retryAfterSeconds: remainingSec,
      })
    }

    const genericChangeResponse = {
      retryAfterSeconds: OTP_COOLDOWN_SECONDS,
      message: 'If this new email address is eligible, a verification code has been sent.',
    }

    const emailTaken = await User.findOne({ email: newEmail, _id: { $ne: user._id } }).select('_id').lean()
    if (emailTaken) {
      user.pendingEmailOtp = {
        ...(user.pendingEmailOtp?.toObject?.() || {}),
        lastSentAt: new Date(),
      }
      await user.save()
      await bcrypt.hash('000000', 10).catch(() => {})
      return sendSuccess(res, 200, genericChangeResponse)
    }

    const prevPendingEmail = user.pendingEmail
    const delivery = await dispatchUserOtp({
      user,
      fieldName: 'pendingEmailOtp',
      expiryMs: OTP_EXPIRY_MS,
      beforeSave: (u) => {
        u.pendingEmail = newEmail
      },
      onRollback: (u) => {
        u.pendingEmail = prevPendingEmail
      },
      sendFn: (_u, otp) => sendEmailChangeOtpEmail({ to: newEmail, otp, name: user.name }),
      unconfiguredCode: 'SMTP_NOT_CONFIGURED',
      deliveryFailureMessage: 'Unable to send verification email right now. Please try again later.',
    })
    if (!delivery.ok) {
      return res.status(delivery.status).json(delivery.body)
    }

    return sendSuccess(res, 200, genericChangeResponse)
  } catch (err) {
    return next(err)
  }
}

async function verifyEmailChange(req, res, next) {
  try {
    const { otp } = req.validatedBody
    const user = await User.findById(req.user._id).select('+pendingEmailOtp.otpHash')
    if (!user || !user.isActive) {
      return sendError(res, 401, 'Please register or login first.')
    }

    if (!user.pendingEmail) {
      return sendError(res, 400, 'No pending email change request found.')
    }

    const result = await verifyUserOtpField(user, 'pendingEmailOtp', otp)
    if (!result.ok) {
      return sendError(res, result.status, result.message)
    }

    const nextEmail = user.pendingEmail
    const taken = await User.findOne({ email: nextEmail, _id: { $ne: user._id } }).select('_id').lean()
    if (taken) {
      user.pendingEmail = undefined
      user.pendingEmailOtp = undefined
      await user.save()
      return sendError(res, 409, 'This email address is already registered to another account.')
    }

    user.email = nextEmail
    user.emailVerifiedAt = new Date()
    user.pendingEmail = undefined
    user.pendingEmailOtp = undefined
    user.tokenVersion = (Number.isInteger(user.tokenVersion) ? user.tokenVersion : 0) + 1
    await user.save()

    setSessionCookie(res, user, false)

    await Notification.create({
      user: user._id,
      type: 'SECURITY',
      title: 'Primary email updated',
      message: 'Your GHOOMI primary email address was verified and updated.',
    }).catch(() => {})

    return sendSuccess(res, 200, {
      message: 'Email address verified and updated successfully.',
      user: user.toSafeJSON(),
    })
  } catch (err) {
    if (err && err.code === 11000) {
      return sendError(res, 409, 'This email address is already registered to another account.')
    }
    return next(err)
  }
}

async function sendPhoneVerificationOtp(req, res, next) {
  try {
    if (!isSmsConfigured()) {
      return sendError(
        res,
        503,
        'SMS OTP delivery is not configured yet. Please configure MSG91 credentials in backend .env.'
      )
    }

    const user = await User.findById(req.user._id).select('+mobileOtp.otpHash')
    if (!user || !user.isActive) {
      return sendError(res, 401, 'Please register or login first.')
    }
    if (!user.phone) {
      return sendError(
        res,
        400,
        'Please save a valid mobile number on your profile before requesting verification.'
      )
    }

    const delivery = await dispatchUserOtp({
      user,
      fieldName: 'mobileOtp',
      expiryMs: MOBILE_OTP_EXPIRY_MS,
      sendFn: (u, otp) => sendSmsOtp({ phone: u.phone, otp, expiryMinutes: 5 }),
      unconfiguredCode: 'SMS_NOT_CONFIGURED',
      deliveryFailureMessage: 'Unable to send verification SMS right now. Please try again later.',
    })
    if (!delivery.ok) {
      return res.status(delivery.status).json(delivery.body)
    }

    return sendSuccess(res, 200, {
      retryAfterSeconds: OTP_COOLDOWN_SECONDS,
      message: 'Verification SMS sent to your registered mobile number.',
    })
  } catch (err) {
    return next(err)
  }
}

async function verifyPhoneVerificationOtp(req, res, next) {
  try {
    const { otp } = req.validatedBody
    const user = await User.findById(req.user._id).select('+mobileOtp.otpHash')
    if (!user || !user.isActive) {
      return sendError(res, 401, 'Please register or login first.')
    }
    if (!user.phone) {
      return sendError(res, 400, 'No mobile number on profile.')
    }

    const result = await verifyUserOtpField(user, 'mobileOtp', otp)
    if (!result.ok) {
      return sendError(res, result.status, result.message)
    }

    user.phoneVerified = true
    user.phoneVerifiedAt = new Date()
    await user.save()

    return sendSuccess(res, 200, {
      message: 'Mobile number verified successfully.',
      user: user.toSafeJSON(),
    })
  } catch (err) {
    return next(err)
  }
}

function buildOwnedSubResourceHandlers({ Model, listKey, itemKey, notFoundMessage, beforeUpdate }) {
  return {
    list: async (req, res, next) => {
      try {
        const docs = await Model.find({ owner: req.user._id }).sort({ createdAt: -1 })
        const formatted = docs.map((d) => d.toSafeJSON())
        return sendSuccess(res, 200, { data: formatted, [listKey]: formatted })
      } catch (err) {
        return next(err)
      }
    },
    create: async (req, res, next) => {
      try {
        const doc = await Model.create({ ...req.validatedBody, owner: req.user._id })
        const formatted = doc.toSafeJSON()
        return sendSuccess(res, 201, {
          message: 'Saved successfully.',
          data: formatted,
          [itemKey]: formatted,
        })
      } catch (err) {
        return next(err)
      }
    },
    update: async (req, res, next) => {
      try {
        if (!isValidObjectId(req.params.id)) {
          return sendError(res, 404, notFoundMessage)
        }
        const doc = await Model.findOne({ _id: req.params.id, owner: req.user._id })
        if (!doc) {
          return sendError(res, 404, notFoundMessage)
        }
        if (beforeUpdate) beforeUpdate(doc, req.validatedBody)
        Object.assign(doc, req.validatedBody)
        await doc.save()
        const formatted = doc.toSafeJSON()
        return sendSuccess(res, 200, {
          message: 'Updated successfully.',
          data: formatted,
          [itemKey]: formatted,
        })
      } catch (err) {
        return next(err)
      }
    },
    remove: async (req, res, next) => {
      try {
        if (!isValidObjectId(req.params.id)) {
          return sendError(res, 404, notFoundMessage)
        }
        const deleted = await Model.findOneAndDelete({ _id: req.params.id, owner: req.user._id })
        if (!deleted) {
          return sendError(res, 404, notFoundMessage)
        }
        return sendSuccess(res, 200, { message: 'Deleted successfully.' })
      } catch (err) {
        return next(err)
      }
    },
  }
}

module.exports = {
  getProfile,
  updateProfile,
  sendEmailChangeChallenge,
  requestEmailChange,
  verifyEmailChange,
  sendPhoneVerificationOtp,
  verifyPhoneVerificationOtp,
  buildOwnedSubResourceHandlers,
}
