const express = require('express')
const User = require('../models/User')
const { requireDatabase } = require('../middleware/dbReady')
const { requireAuth } = require('../middleware/auth')
const {
  normalizeEmail,
  isValidEmail,
  normalizePhone,
  sanitizeText,
} = require('../utils/normalize')

const router = express.Router()

const ALLOWED_TRAVEL_STYLES = new Set(['relaxed', 'balanced', 'adventure', 'luxury', 'budget'])

router.get('/profile', requireDatabase, requireAuth, (req, res) => {
  return res.status(200).json({
    success: true,
    user: req.user.toSafeJSON(),
  })
})

async function handleProfileUpdate(req, res, next) {
  try {
    const body = req.body || {}
    // Authenticated user comes ONLY from verified server-side session token
    const user = await User.findById(req.user._id)
    if (!user || !user.isActive) {
      return res.status(401).json({
        success: false,
        message: 'Please register or login first.',
      })
    }

    if (body.name !== undefined) {
      const name = sanitizeText(body.name, 120)
      if (!name || name.length < 2) {
        return res.status(400).json({
          success: false,
          message: 'Invalid information. Please check your details.',
        })
      }
      user.name = name
    }

    if (body.email !== undefined) {
      const email = normalizeEmail(body.email)
      if (!isValidEmail(email)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid information. Please check your details.',
        })
      }
      if (email !== user.email) {
        const emailTaken = await User.findOne({ email, _id: { $ne: user._id } }).select('_id')
        if (emailTaken) {
          return res.status(409).json({
            success: false,
            message: 'This email address is already registered to another account.',
          })
        }
        user.email = email
      }
    }

    if (body.phone !== undefined) {
      const phone = normalizePhone(body.phone)
      if (!phone) {
        return res.status(400).json({
          success: false,
          message: 'Invalid information. Please check your details.',
        })
      }
      if (phone !== user.phone) {
        const phoneTaken = await User.findOne({ phone, _id: { $ne: user._id } }).select('_id')
        if (phoneTaken) {
          return res.status(409).json({
            success: false,
            message: 'This mobile number is already registered to another account.',
          })
        }
        user.phone = phone
      }
    }

    if (body.preferences && typeof body.preferences === 'object') {
      const currentPrefs = user.preferences ? user.preferences.toObject?.() || { ...user.preferences } : {}
      const incoming = body.preferences

      if (incoming.preferredCity !== undefined) {
        currentPrefs.preferredCity = sanitizeText(incoming.preferredCity, 100)
      }
      if (incoming.travelStyle !== undefined) {
        if (!ALLOWED_TRAVEL_STYLES.has(incoming.travelStyle)) {
          return res.status(400).json({
            success: false,
            message: 'Invalid information. Please check your details.',
          })
        }
        currentPrefs.travelStyle = incoming.travelStyle
      }
      if (incoming.emergencyContactName !== undefined) {
        currentPrefs.emergencyContactName = sanitizeText(incoming.emergencyContactName, 120)
      }
      if (incoming.emergencyContactPhone !== undefined) {
        const rawEmergencyPhone = String(incoming.emergencyContactPhone || '').trim()
        if (rawEmergencyPhone === '') {
          currentPrefs.emergencyContactPhone = ''
        } else {
          const normalizedEmergency = normalizePhone(rawEmergencyPhone)
          if (!normalizedEmergency) {
            return res.status(400).json({
              success: false,
              message: 'Invalid information. Please check your details.',
            })
          }
          currentPrefs.emergencyContactPhone = normalizedEmergency
        }
      }
      currentPrefs.currency = 'INR'
      user.preferences = currentPrefs
    }

    if (body.businessDetails && typeof body.businessDetails === 'object' && user.accountType === 'partner_application') {
      const currentBiz = user.businessDetails ? user.businessDetails.toObject?.() || { ...user.businessDetails } : {}
      if (body.businessDetails.businessName !== undefined) {
        currentBiz.businessName = sanitizeText(body.businessDetails.businessName, 150)
      }
      if (body.businessDetails.businessType !== undefined) {
        currentBiz.businessType = sanitizeText(body.businessDetails.businessType, 120)
      }
      if (body.businessDetails.city !== undefined) {
        currentBiz.city = sanitizeText(body.businessDetails.city, 100)
      }
      user.businessDetails = currentBiz
    }

    // Update existing document only (never upsert, never create a new user)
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

router.put('/profile', requireDatabase, requireAuth, handleProfileUpdate)
router.patch('/profile', requireDatabase, requireAuth, handleProfileUpdate)

module.exports = router
