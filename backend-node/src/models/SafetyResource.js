const mongoose = require('mongoose')

const SAFETY_CATEGORIES = ['EMERGENCY_HELPLINE', 'MEDICAL', 'EMBASSY_ADVISORY', 'TRANSPORT_SAFETY', 'GENERAL']

const safetyResourceSchema = new mongoose.Schema(
  {
    slug: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 140,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 180,
    },
    category: {
      type: String,
      enum: SAFETY_CATEGORIES,
      required: true,
    },
    region: {
      type: String,
      trim: true,
      maxlength: 120,
      default: 'India National',
    },
    phone: {
      type: String,
      trim: true,
      maxlength: 40,
      default: '',
    },
    url: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    summary: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    sourceName: {
      type: String,
      trim: true,
      maxlength: 180,
      default: 'Official Public Emergency Directory',
    },
    verifiedAt: {
      type: Date,
      default: null,
    },
    priority: {
      type: Number,
      default: 100,
      min: 0,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    collection: 'safety_resources',
    timestamps: true,
  }
)

safetyResourceSchema.index({ slug: 1 }, { unique: true, name: 'uniq_safety_slug' })
safetyResourceSchema.index({ isActive: 1, priority: 1, title: 1 })
safetyResourceSchema.index({ category: 1, region: 1 })

module.exports = {
  SafetyResource: mongoose.model('SafetyResource', safetyResourceSchema),
  SAFETY_CATEGORIES,
}
