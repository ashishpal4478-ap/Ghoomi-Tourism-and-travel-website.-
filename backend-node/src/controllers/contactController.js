const ContactMessage = require('../models/ContactMessage')
const { parseBoundedLimit } = require('../utils/queryHelpers')
const { sendSuccess } = require('../utils/apiResponse')

async function submitContact(req, res, next) {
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

    return sendSuccess(res, 201, {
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
}

async function listMyContacts(req, res, next) {
  try {
    const limit = parseBoundedLimit(req.query.limit, { defaultLimit: 50, maxLimit: 100 })
    const rows = await ContactMessage.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(limit).lean()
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
    return sendSuccess(res, 200, {
      data: messages,
      messages,
    })
  } catch (err) {
    return next(err)
  }
}

module.exports = {
  submitContact,
  listMyContacts,
}
