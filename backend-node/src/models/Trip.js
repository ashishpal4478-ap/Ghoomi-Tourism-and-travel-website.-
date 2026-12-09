const mongoose = require('mongoose')
const { isSafeIntegerMinor } = require('../utils/normalize')

const TRIP_STATUSES = ['DRAFT', 'PLANNED', 'ACTIVE', 'COMPLETED', 'CANCELLED']
const PLAN_MODES = ['BUDGET', 'BALANCED', 'COMFORT', 'CUSTOM']

const tripSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Trip owner is required'],
    },
    title: {
      type: String,
      required: [true, 'Trip title is required'],
      trim: true,
      maxlength: 180,
    },
    originLabel: {
      type: String,
      required: [true, 'Origin is required'],
      trim: true,
      maxlength: 160,
    },
    destinationLabel: {
      type: String,
      required: [true, 'Destination is required'],
      trim: true,
      maxlength: 160,
    },
    destination: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Destination',
      default: null,
    },
    startDate: {
      type: Date,
      required: [true, 'Start date is required'],
    },
    endDate: {
      type: Date,
      required: [true, 'End date is required'],
    },
    timezone: {
      type: String,
      trim: true,
      maxlength: 80,
      default: 'Asia/Kolkata',
    },
    travelerCount: {
      type: Number,
      required: true,
      min: 1,
      max: 30,
      default: 1,
      validate: {
        validator: Number.isInteger,
        message: 'Traveler count must be a whole number.',
      },
    },
    status: {
      type: String,
      enum: TRIP_STATUSES,
      default: 'DRAFT',
      required: true,
    },
    planMode: {
      type: String,
      enum: PLAN_MODES,
      default: 'BALANCED',
      required: true,
    },
    targetBudgetMinor: {
      type: Number,
      min: 0,
      default: 0,
      validate: {
        validator: isSafeIntegerMinor,
        message: 'targetBudgetMinor must be a non-negative integer in paise.',
      },
    },
    currency: {
      type: String,
      trim: true,
      uppercase: true,
      minlength: 3,
      maxlength: 3,
      default: 'INR',
    },
    ownVehicle: {
      type: Boolean,
      default: false,
    },
    alreadyHaveStay: {
      type: Boolean,
      default: false,
    },
    preferences: {
      type: mongoose.Schema.Types.Mixed,
      default: '',
      validate: {
        validator(val) {
          if (val === undefined || val === null || val === '') return true
          if (typeof val === 'string') return val.length <= 4000
          if (typeof val !== 'object' || Array.isArray(val)) return false
          try {
            const json = JSON.stringify(val)
            if (json.length > 4096) return false
            const stack = [val]
            while (stack.length > 0) {
              const cur = stack.pop()
              if (!cur || typeof cur !== 'object') continue
              for (const [k, v] of Object.entries(cur)) {
                if (!Array.isArray(cur) && (k.startsWith('$') || k.includes('.'))) return false
                if (v && typeof v === 'object') stack.push(v)
              }
            }
            return true
          } catch {
            return false
          }
        },
        message: 'Trip preferences contain invalid structure or exceed size limits.',
      },
    },
    version: {
      type: Number,
      required: true,
      min: 1,
      default: 1,
    },
  },
  {
    collection: 'trips',
    timestamps: true,
  }
)

tripSchema.index({ owner: 1, updatedAt: -1 })
tripSchema.index({ owner: 1, status: 1, updatedAt: -1 })

module.exports = {
  Trip: mongoose.model('Trip', tripSchema),
  TRIP_STATUSES,
  PLAN_MODES,
}
