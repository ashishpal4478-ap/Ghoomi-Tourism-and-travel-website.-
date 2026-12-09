const express = require('express')
const mongoose = require('mongoose')
const bcrypt = require('bcryptjs')
const User = require('../models/User')
const Notification = require('../models/Notification')
const { SavedTraveller } = require('../models/SavedTraveller')
const EmergencyContact = require('../models/EmergencyContact')
const authRoutes = require('./authRoutes')
const { requireDatabase } = require('../middleware/dbReady')
const { requireAuth, setSessionCookie } = require('../middleware/auth')
const { otpLimiter } = require('../middleware/rateLimiters')
const { validateBody } = require('../middleware/validate')
const { isSmtpConfigured, sendEmailChangeOtpEmail, sendEmailChangeStepUpOtpEmail } = require('../utils/mailer')
const { isSmsConfigured, sendSmsOtp } = require('../utils/smsProvider')
const {
  updateProfileSchema,
  emailChangeRequestSchema,
  emailChangeVerifySchema,
  phoneVerifyConfirmSchema,
  savedTravellerSchema,
  updateSavedTravellerSchema,
  emergencyContactSchema,
  updateEmergencyContactSchema,
} = require('../utils/schemas')

const router = express.Router()

router.get('/profile', requireDatabase, requireAuth, (req, res) => {
  return res.status(200).json({
    success: true,
    user: req.user.toSafeJSON(),
  })
})

async function handleProfileUpdate(req, res, next) {
  try {
    const body = req.validatedBody
    const user = await User.findById(req.user._id)
    if (!user || !user.isActive) {
      return res.status(401).json({
        success: false,
        message: 'Please register or login first.',
      })
    }

    if (body.name !== undefined) {
      user.name = body.name
    }

    if (body.email !== undefined && body.email !== user.email) {
      return res.status(403).json({
        success: false,
        code: 'EMAIL_CHANGE_REQUIRES_VERIFICATION',
        message:
          'Direct unverified email changes are disabled. Please verify your new email address via the email update verification flow.',
      })
    }

    if (body.phone !== undefined && body.phone !== user.phone) {
      const phoneTaken = await User.findOne({ phone: body.phone, _id: { $ne: user._id } }).select('_id')
      if (phoneTaken) {
        return res.status(409).json({
          success: false,
          message: 'This mobile number is already registered to another account.',
        })
      }
      user.phone = body.phone
      user.phoneVerified = false
      user.phoneVerifiedAt = null
      user.mobileOtp = undefined
    }

    if (body.preferences) {
      const currentPrefs = user.preferences ? user.preferences.toObject?.() || { ...user.preferences } : {}
      const incoming = body.preferences

      if (incoming.preferredCity !== undefined) {
        currentPrefs.preferredCity = incoming.preferredCity
      }
      if (incoming.travelStyle !== undefined) {
        currentPrefs.travelStyle = incoming.travelStyle
      }
      if (incoming.emergencyContactName !== undefined) {
        currentPrefs.emergencyContactName = incoming.emergencyContactName
      }
      if (incoming.emergencyContactPhone !== undefined) {
        currentPrefs.emergencyContactPhone = incoming.emergencyContactPhone
      }
      currentPrefs.currency = 'INR'
      user.preferences = currentPrefs
    }

    if (body.businessDetails && user.accountType === 'partner_application') {
      const currentBiz = user.businessDetails ? user.businessDetails.toObject?.() || { ...user.businessDetails } : {}
      if (body.businessDetails.businessName !== undefined) {
        currentBiz.businessName = body.businessDetails.businessName
      }
      if (body.businessDetails.businessType !== undefined) {
        currentBiz.businessType = body.businessDetails.businessType
      }
      if (body.businessDetails.city !== undefined) {
        currentBiz.city = body.businessDetails.city
      }
      user.businessDetails = currentBiz
    }

    await user.save()

    return res.status(200).json({
      success: true,
      message: 'Data updated successfully!',
      user: user.toSafeJSON(),
    })
  } catch (err) {
    if (err && err.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'Email or mobile number is already registered to another account.',
      })
    }
    return next(err)
  }
}

router.put('/profile', requireDatabase, requireAuth, validateBody(updateProfileSchema), handleProfileUpdate)
router.patch('/profile', requireDatabase, requireAuth, validateBody(updateProfileSchema), handleProfileUpdate)

const EMAIL_CHANGE_REAUTH_MAX_AGE_SEC = 5 * 60

function hasFreshStepUpSession(req) {
  const iat = req.authClaims && typeof req.authClaims.iat === 'number' ? req.authClaims.iat : 0
  if (!iat) return false
  return Math.floor(Date.now() / 1000) - iat <= EMAIL_CHANGE_REAUTH_MAX_AGE_SEC
}

router.post('/email/change-challenge', otpLimiter, requireDatabase, requireAuth, async (req, res, next) => {
  try {
    if (!hasFreshStepUpSession(req)) {
      return res.status(401).json({
        success: false,
        code: 'STEPUP_REAUTH_REQUIRED',
        message: 'Please sign in again before verifying your existing email for an email change.',
      })
    }

    const user = await User.findById(req.user._id).select('+emailChangeStepUpOtp.otpHash')
    if (!user || !user.isActive) {
      return res.status(401).json({ success: false, message: 'Please register or login first.' })
    }

    if (!isSmtpConfigured()) {
      return res.status(503).json({
        success: false,
        message: 'Email OTP delivery is not configured yet. Please configure SMTP credentials in backend .env.',
      })
    }

    const remainingSec = authRoutes.getCooldownRemainingSeconds(user.emailChangeStepUpOtp)
    if (remainingSec > 0) {
      return res.status(429).json({
        success: false,
        message: `Please wait ${remainingSec}s before requesting another OTP.`,
        retryAfterSeconds: remainingSec,
      })
    }

    const prevRecord = user.emailChangeStepUpOtp
      ? user.emailChangeStepUpOtp.toObject?.() || { ...user.emailChangeStepUpOtp }
      : undefined
    const { otp, record } = await authRoutes.generateOtpRecord(Date.now(), authRoutes.OTP_EXPIRY_MS)
    user.emailChangeStepUpOtp = record
    await user.save()

    try {
      await sendEmailChangeStepUpOtpEmail({ to: user.email, otp, name: user.name })
    } catch (mailErr) {
      user.emailChangeStepUpOtp = prevRecord
      await user.save().catch(() => {})
      if (mailErr && mailErr.code === 'SMTP_NOT_CONFIGURED') {
        return res.status(503).json({ success: false, message: mailErr.message })
      }
      return res.status(502).json({
        success: false,
        message: 'Unable to send verification email right now. Please try again later.',
      })
    }

    return res.status(200).json({
      success: true,
      retryAfterSeconds: authRoutes.OTP_COOLDOWN_SECONDS,
      message: 'Step-up verification code sent to your current email address.',
    })
  } catch (err) {
    return next(err)
  }
})

router.post(
  '/email/change-request',
  otpLimiter,
  requireDatabase,
  requireAuth,
  validateBody(emailChangeRequestSchema),
  async (req, res, next) => {
    try {
      const { newEmail, currentPassword, stepUpOtp } = req.validatedBody
      const user = await User.findById(req.user._id).select(
        '+passwordHash +pendingEmailOtp.otpHash +emailChangeStepUpOtp.otpHash'
      )
      if (!user || !user.isActive) {
        return res.status(401).json({ success: false, message: 'Please register or login first.' })
      }

      const providers = Array.isArray(user.authProviders) ? user.authProviders : ['local']
      if (providers.includes('local')) {
        if (!currentPassword || !(await bcrypt.compare(currentPassword, user.passwordHash))) {
          return res.status(401).json({
            success: false,
            code: 'STEPUP_PASSWORD_INVALID',
            message: 'Current password verification is required before changing your email.',
          })
        }
      } else {
        if (!hasFreshStepUpSession(req)) {
          return res.status(401).json({
            success: false,
            code: 'STEPUP_REAUTH_REQUIRED',
            message: 'Please sign in again with Google before requesting an email change.',
          })
        }
        if (!stepUpOtp) {
          return res.status(401).json({
            success: false,
            code: 'STEPUP_OTP_REQUIRED',
            message: 'Please verify your current email with a step-up OTP before requesting an email change.',
          })
        }
        const stepUpResult = await authRoutes.verifyUserOtpField(user, 'emailChangeStepUpOtp', stepUpOtp)
        if (!stepUpResult.ok) {
          return res.status(stepUpResult.status).json({ success: false, message: stepUpResult.message })
        }
        user.emailChangeStepUpOtp = undefined
      }

      if (newEmail === user.email) {
        return res.status(400).json({
          success: false,
          message: 'New email address must be different from your current email.',
        })
      }

      if (!isSmtpConfigured()) {
        return res.status(503).json({
          success: false,
          message: 'Email OTP delivery is not configured yet. Please configure SMTP credentials in backend .env.',
        })
      }

      const remainingSec = authRoutes.getCooldownRemainingSeconds(user.pendingEmailOtp)
      if (remainingSec > 0) {
        return res.status(429).json({
          success: false,
          message: `Please wait ${remainingSec}s before requesting another OTP.`,
          retryAfterSeconds: remainingSec,
        })
      }

      const genericChangeResponse = {
        success: true,
        retryAfterSeconds: authRoutes.OTP_COOLDOWN_SECONDS,
        message: 'If this new email address is eligible, a verification code has been sent.',
      }

      const emailTaken = await User.findOne({ email: newEmail, _id: { $ne: user._id } }).select('_id').lean()
      if (emailTaken) {
        // Record cooldown timestamp without updating pendingEmail or notifying the external target (prevents email enumeration).
        user.pendingEmailOtp = {
          ...(user.pendingEmailOtp?.toObject?.() || {}),
          lastSentAt: new Date(),
        }
        await user.save()
        await bcrypt.hash('000000', 10).catch(() => {})
        return res.status(200).json(genericChangeResponse)
      }

      const prevPendingEmail = user.pendingEmail
      const prevPendingOtp = user.pendingEmailOtp
        ? user.pendingEmailOtp.toObject?.() || { ...user.pendingEmailOtp }
        : undefined
      const { otp, record } = await authRoutes.generateOtpRecord(Date.now(), authRoutes.OTP_EXPIRY_MS)
      user.pendingEmail = newEmail
      user.pendingEmailOtp = record
      await user.save()

      try {
        await sendEmailChangeOtpEmail({ to: newEmail, otp, name: user.name })
      } catch (mailErr) {
        user.pendingEmail = prevPendingEmail
        user.pendingEmailOtp = prevPendingOtp
        await user.save().catch(() => {})
        if (mailErr && mailErr.code === 'SMTP_NOT_CONFIGURED') {
          return res.status(503).json({ success: false, message: mailErr.message })
        }
        return res.status(502).json({
          success: false,
          message: 'Unable to send verification email right now. Please try again later.',
        })
      }

      return res.status(200).json(genericChangeResponse)
    } catch (err) {
      return next(err)
    }
  }
)

router.post(
  '/email/change-verify',
  otpLimiter,
  requireDatabase,
  requireAuth,
  validateBody(emailChangeVerifySchema),
  async (req, res, next) => {
    try {
      const { otp } = req.validatedBody
      const user = await User.findById(req.user._id).select('+pendingEmailOtp.otpHash')
      if (!user || !user.isActive) {
        return res.status(401).json({ success: false, message: 'Please register or login first.' })
      }

      if (!user.pendingEmail) {
        return res.status(400).json({
          success: false,
          message: 'No pending email change request found.',
        })
      }

      const result = await authRoutes.verifyUserOtpField(user, 'pendingEmailOtp', otp)
      if (!result.ok) {
        return res.status(result.status).json({ success: false, message: result.message })
      }

      const nextEmail = user.pendingEmail
      const taken = await User.findOne({ email: nextEmail, _id: { $ne: user._id } }).select('_id').lean()
      if (taken) {
        user.pendingEmail = undefined
        user.pendingEmailOtp = undefined
        await user.save()
        return res.status(409).json({
          success: false,
          message: 'This email address is already registered to another account.',
        })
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

      return res.status(200).json({
        success: true,
        message: 'Email address verified and updated successfully.',
        user: user.toSafeJSON(),
      })
    } catch (err) {
      if (err && err.code === 11000) {
        return res.status(409).json({
          success: false,
          message: 'This email address is already registered to another account.',
        })
      }
      return next(err)
    }
  }
)

router.post('/phone/send-otp', otpLimiter, requireDatabase, requireAuth, async (req, res, next) => {
  try {
    if (!isSmsConfigured()) {
      return res.status(503).json({
        success: false,
        message: 'SMS OTP delivery is not configured yet. Please configure MSG91 credentials in backend .env.',
      })
    }

    const user = await User.findById(req.user._id).select('+mobileOtp.otpHash')
    if (!user || !user.isActive) {
      return res.status(401).json({ success: false, message: 'Please register or login first.' })
    }
    if (!user.phone) {
      return res.status(400).json({
        success: false,
        message: 'Please save a valid mobile number on your profile before requesting verification.',
      })
    }

    const remainingSec = authRoutes.getCooldownRemainingSeconds(user.mobileOtp)
    if (remainingSec > 0) {
      return res.status(429).json({
        success: false,
        message: `Please wait ${remainingSec}s before requesting another OTP.`,
        retryAfterSeconds: remainingSec,
      })
    }

    const prevRecord = user.mobileOtp ? user.mobileOtp.toObject?.() || { ...user.mobileOtp } : undefined
    const { otp, record } = await authRoutes.generateOtpRecord(Date.now(), authRoutes.MOBILE_OTP_EXPIRY_MS)
    user.mobileOtp = record
    await user.save()

    try {
      await sendSmsOtp({ phone: user.phone, otp, expiryMinutes: 5 })
    } catch (deliveryErr) {
      user.mobileOtp = prevRecord
      await user.save().catch(() => {})
      if (deliveryErr && deliveryErr.code === 'SMS_NOT_CONFIGURED') {
        return res.status(503).json({ success: false, message: deliveryErr.message })
      }
      return res.status(502).json({
        success: false,
        message: 'Unable to send verification SMS right now. Please try again later.',
      })
    }

    return res.status(200).json({
      success: true,
      retryAfterSeconds: authRoutes.OTP_COOLDOWN_SECONDS,
      message: 'Verification SMS sent to your registered mobile number.',
    })
  } catch (err) {
    return next(err)
  }
})

router.post(
  '/phone/verify-otp',
  otpLimiter,
  requireDatabase,
  requireAuth,
  validateBody(phoneVerifyConfirmSchema),
  async (req, res, next) => {
    try {
      const { otp } = req.validatedBody
      const user = await User.findById(req.user._id).select('+mobileOtp.otpHash')
      if (!user || !user.isActive) {
        return res.status(401).json({ success: false, message: 'Please register or login first.' })
      }
      if (!user.phone) {
        return res.status(400).json({ success: false, message: 'No mobile number on profile.' })
      }

      const result = await authRoutes.verifyUserOtpField(user, 'mobileOtp', otp)
      if (!result.ok) {
        return res.status(result.status).json({ success: false, message: result.message })
      }

      user.phoneVerified = true
      user.phoneVerifiedAt = new Date()
      await user.save()

      return res.status(200).json({
        success: true,
        message: 'Mobile number verified successfully.',
        user: user.toSafeJSON(),
      })
    } catch (err) {
      return next(err)
    }
  }
)

function mountOwnedSubResource({
  basePath,
  Model,
  listKey,
  itemKey,
  createSchema,
  updateSchema,
  notFoundMessage,
  beforeUpdate,
}) {
  router.get(basePath, requireDatabase, requireAuth, async (req, res, next) => {
    try {
      const docs = await Model.find({ owner: req.user._id }).sort({ createdAt: -1 })
      const formatted = docs.map((d) => d.toSafeJSON())
      return res.status(200).json({
        success: true,
        data: formatted,
        [listKey]: formatted,
      })
    } catch (err) {
      return next(err)
    }
  })

  router.post(basePath, requireDatabase, requireAuth, validateBody(createSchema), async (req, res, next) => {
    try {
      const doc = await Model.create({
        ...req.validatedBody,
        owner: req.user._id,
      })
      const formatted = doc.toSafeJSON()
      return res.status(201).json({
        success: true,
        message: 'Saved successfully.',
        data: formatted,
        [itemKey]: formatted,
      })
    } catch (err) {
      return next(err)
    }
  })

  async function updateOne(req, res, next) {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(404).json({ success: false, message: notFoundMessage })
      }
      const doc = await Model.findOne({ _id: req.params.id, owner: req.user._id })
      if (!doc) {
        return res.status(404).json({ success: false, message: notFoundMessage })
      }
      if (beforeUpdate) {
        beforeUpdate(doc, req.validatedBody)
      }
      Object.assign(doc, req.validatedBody)
      await doc.save()
      const formatted = doc.toSafeJSON()
      return res.status(200).json({
        success: true,
        message: 'Updated successfully.',
        data: formatted,
        [itemKey]: formatted,
      })
    } catch (err) {
      return next(err)
    }
  }

  router.patch(`${basePath}/:id`, requireDatabase, requireAuth, validateBody(updateSchema), updateOne)
  router.put(`${basePath}/:id`, requireDatabase, requireAuth, validateBody(updateSchema), updateOne)

  router.delete(`${basePath}/:id`, requireDatabase, requireAuth, async (req, res, next) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(404).json({ success: false, message: notFoundMessage })
      }
      const deleted = await Model.findOneAndDelete({ _id: req.params.id, owner: req.user._id })
      if (!deleted) {
        return res.status(404).json({ success: false, message: notFoundMessage })
      }
      return res.status(200).json({
        success: true,
        message: 'Deleted successfully.',
      })
    } catch (err) {
      return next(err)
    }
  })
}

mountOwnedSubResource({
  basePath: '/travellers',
  Model: SavedTraveller,
  listKey: 'travellers',
  itemKey: 'traveller',
  createSchema: savedTravellerSchema,
  updateSchema: updateSavedTravellerSchema,
  notFoundMessage: 'Saved traveller not found.',
})

mountOwnedSubResource({
  basePath: '/emergency-contacts',
  Model: EmergencyContact,
  listKey: 'emergencyContacts',
  itemKey: 'emergencyContact',
  createSchema: emergencyContactSchema,
  updateSchema: updateEmergencyContactSchema,
  notFoundMessage: 'Emergency contact not found.',
  beforeUpdate: (doc, incoming) => {
    if (incoming.contactPhoneE164 !== undefined && incoming.contactPhoneE164 !== doc.contactPhoneE164) {
      doc.verifiedAt = null
    }
  },
})

module.exports = router
