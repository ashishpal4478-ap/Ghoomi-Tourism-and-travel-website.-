const express = require('express')
const ContactMessage = require('../models/ContactMessage')
const { requireDatabase } = require('../middleware/dbReady')
const { optionalAuth } = require('../middleware/auth')
const { validateBody } = require('../middleware/validate')
const { createContactSchema } = require('../utils/schemas')

const router = express.Router()

router.post('/', requireDatabase, optionalAuth, validateBody(createContactSchema), async (req, res, next) => {
  try {
    const { name, email, phone, subject, message } = req.validatedBody

    const doc = await ContactMessage.create({
      user: req.user ? req.user._id : null,
      name,
      email,
      phone,
      subject: subject || 'General Inquiry',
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
