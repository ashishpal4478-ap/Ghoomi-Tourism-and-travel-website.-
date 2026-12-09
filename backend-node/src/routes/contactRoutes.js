const express = require('express')
const ContactMessage = require('../models/ContactMessage')
const { requireDatabase } = require('../middleware/dbReady')
const { optionalAuth, requireAuth } = require('../middleware/auth')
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

router.get('/my', requireDatabase, requireAuth, async (req, res, next) => {
  try {
    const rows = await ContactMessage.find({ user: req.user._id }).sort({ createdAt: -1 }).lean()
    const messages = rows.map((row) => ({
      id: row._id.toString(),
      name: row.name,
      email: row.email,
      phone: row.phone,
      subject: row.subject,
      message: row.message,
      status: row.status,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    }))
    return res.status(200).json({
      success: true,
      data: messages,
      messages,
    })
  } catch (err) {
    return next(err)
  }
})

module.exports = router
