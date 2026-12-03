const express = require('express')
const ContactMessage = require('../models/ContactMessage')
const { requireDatabase } = require('../middleware/dbReady')
const { optionalAuth } = require('../middleware/auth')
const {
  normalizeEmail,
  isValidEmail,
  normalizePhone,
  sanitizeText,
} = require('../utils/normalize')

const router = express.Router()

router.post('/', requireDatabase, optionalAuth, async (req, res, next) => {
  try {
    const body = req.body || {}
    const name = sanitizeText(body.name, 120)
    const email = normalizeEmail(body.email)
    const phone = normalizePhone(body.phone)
    const subject = sanitizeText(body.subject || 'General Inquiry', 160)
    const message = sanitizeText(body.message, 2000)

    if (!name || name.length < 2 || !isValidEmail(email) || !phone || !message || message.length < 5) {
      return res.status(400).json({
        success: false,
        message: 'Invalid information. Please check your details.',
      })
    }

    const doc = await ContactMessage.create({
      user: req.user ? req.user._id : null,
      name,
      email,
      phone,
      subject,
      message,
      status: 'NEW',
    })

    return res.status(201).json({
      success: true,
      message: 'Message sent successfully! Our team will respond shortly.',
      contactMessage: {
        id: doc._id.toString(),
        name: doc.name,
        subject: doc.subject,
        status: doc.status,
        createdAt: doc.createdAt,
      },
    })
  } catch (err) {
    return next(err)
  }
})

module.exports = router
