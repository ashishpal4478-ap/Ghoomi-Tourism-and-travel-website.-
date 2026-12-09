const mongoose = require('mongoose')
const { EMAIL_REGEX, PHONE_E164_REGEX } = require('../utils/normalize')

const contactMessageSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [120, 'Name must not exceed 120 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      trim: true,
      lowercase: true,
      match: [EMAIL_REGEX, 'Please enter a valid email address'],
    },
    phone: {
      type: String,
      required: [true, 'Mobile number is required'],
      trim: true,
      match: [PHONE_E164_REGEX, 'Please enter a valid mobile number'],
    },
    subject: {
      type: String,
      trim: true,
      maxlength: 160,
      default: 'General Inquiry',
    },
    message: {
      type: String,
      required: [true, 'Message is required'],
      trim: true,
      minlength: [5, 'Message must be at least 5 characters'],
      maxlength: [2000, 'Message must not exceed 2000 characters'],
    },
    status: {
      type: String,
      enum: ['NEW', 'IN_REVIEW', 'RESOLVED'],
      default: 'NEW',
    },
  },
  {
    collection: 'contact_messages',
    timestamps: true,
  }
)

contactMessageSchema.index({ createdAt: -1 })
contactMessageSchema.index({ status: 1, createdAt: -1 })
contactMessageSchema.index({ user: 1, createdAt: -1 })

module.exports = mongoose.model('ContactMessage', contactMessageSchema)
