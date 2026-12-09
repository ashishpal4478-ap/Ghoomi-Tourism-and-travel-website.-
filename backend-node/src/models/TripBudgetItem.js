const mongoose = require('mongoose')
const { isSafeIntegerMinor } = require('../utils/normalize')

const BUDGET_CATEGORIES = ['TRANSPORT', 'STAY', 'FOOD', 'ACTIVITIES', 'LOCAL_TRANSIT', 'MISC']
const BUDGET_BASES = ['PER_TRIP', 'PER_PERSON', 'PER_NIGHT', 'PER_DAY']

const tripBudgetItemSchema = new mongoose.Schema(
  {
    trip: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Trip',
      required: true,
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    category: {
      type: String,
      enum: BUDGET_CATEGORIES,
      default: 'MISC',
      required: true,
    },
    label: {
      type: String,
      required: [true, 'Budget item label is required'],
      trim: true,
      maxlength: 180,
    },
    amountMinor: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: isSafeIntegerMinor,
        message: 'amountMinor must be a non-negative integer in paise.',
      },
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
      max: 100,
      default: 1,
      validate: {
        validator: Number.isInteger,
        message: 'quantity must be a whole number.',
      },
    },
    basis: {
      type: String,
      enum: BUDGET_BASES,
      default: 'PER_TRIP',
      required: true,
    },
    currency: {
      type: String,
      trim: true,
      uppercase: true,
      minlength: 3,
      maxlength: 3,
      default: 'INR',
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    sourceType: {
      type: String,
      enum: ['MANUAL', 'ITINERARY_ESTIMATE'],
      default: 'MANUAL',
    },
  },
  {
    collection: 'trip_budget_items',
    timestamps: true,
  }
)

tripBudgetItemSchema.index({ trip: 1, owner: 1, category: 1 })
tripBudgetItemSchema.index({ owner: 1, createdAt: -1 })

module.exports = {
  TripBudgetItem: mongoose.model('TripBudgetItem', tripBudgetItemSchema),
  BUDGET_CATEGORIES,
  BUDGET_BASES,
}
