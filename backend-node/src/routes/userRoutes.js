const express = require('express')
const User = require('../models/User')
const { requireDatabase } = require('../middleware/dbReady')
const { requireAuth } = require('../middleware/auth')
const { validateBody } = require('../middleware/validate')
const { updateProfileSchema } = require('../utils/schemas')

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
      const emailTaken = await User.findOne({ email: body.email, _id: { $ne: user._id } }).select('_id')
      if (emailTaken) {
        return res.status(409).json({
          success: false,
          message: 'This email address is already registered to another account.',
        })
      }
      user.email = body.email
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

module.exports = router
