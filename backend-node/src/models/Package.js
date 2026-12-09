const mongoose = require('mongoose')
const { isSafeIntegerMinor } = require('../utils/normalize')

const packageSchema = new mongoose.Schema(
  {
    slug: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 180,
    },
    category: {
      type: String,
      enum: ['holiday', 'hotel', 'restaurant', 'tour', 'transport'],
      default: 'holiday',
    },
    destination: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    durationDays: {
      type: Number,
      required: true,
      min: 1,
      max: 60,
    },
    estimatedPriceInr: {
      type: Number,
      required: true,
      min: 0,
    },
    estimatedPriceMinor: {
      type: Number,
      min: 0,
      default(doc) {
        const val = doc?.estimatedPriceInr ?? this?.estimatedPriceInr
        return Number.isFinite(val) ? Math.round(val * 100) : 0
      },
      validate: {
        validator: isSafeIntegerMinor,
        message: 'Price minor must be a non-negative integer in paise.',
      },
    },
    availabilityMode: {
      type: String,
      enum: ['PLANNING_ONLY', 'REDIRECT', 'DIRECT_BOOKING'],
      default: 'PLANNING_ONLY',
    },
    summary: {
      type: String,
      trim: true,
      maxlength: 600,
      default: '',
    },
    highlights: {
      type: [String],
      default: [],
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    collection: 'packages',
    timestamps: true,
  }
)

packageSchema.index({ slug: 1 }, { unique: true, name: 'uniq_package_slug' })
packageSchema.index({ category: 1, destination: 1 })
packageSchema.index({ isActive: 1, category: 1, createdAt: -1 })
packageSchema.index({ isActive: 1, createdAt: -1 })

module.exports = mongoose.model('Package', packageSchema)
