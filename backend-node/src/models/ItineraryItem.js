const mongoose = require('mongoose')
const { isSafeIntegerMinor } = require('../utils/normalize')

const ITINERARY_ITEM_CATEGORIES = ['ATTRACTION', 'RESTAURANT', 'ACTIVITY', 'TRANSIT', 'STAY', 'OTHER']

const itineraryItemSchema = new mongoose.Schema(
  {
    trip: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Trip',
      required: [true, 'Trip reference is required'],
    },
    itineraryDay: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ItineraryDay',
      required: [true, 'Itinerary day reference is required'],
    },
    place: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Place',
      default: null,
    },
    itemOrder: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: 'itemOrder must be a whole number.',
      },
    },
    category: {
      type: String,
      enum: ITINERARY_ITEM_CATEGORIES,
      default: 'ACTIVITY',
      required: true,
    },
    title: {
      type: String,
      required: [true, 'Item title is required'],
      trim: true,
      maxlength: 200,
    },
    plannedStart: {
      type: String,
      trim: true,
      maxlength: 40,
      default: '',
    },
    plannedEnd: {
      type: String,
      trim: true,
      maxlength: 40,
      default: '',
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    estimateMinor: {
      type: Number,
      min: 0,
      default: 0,
      validate: {
        validator: isSafeIntegerMinor,
        message: 'estimateMinor must be a non-negative integer in paise.',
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
  },
  {
    collection: 'itinerary_items',
    timestamps: true,
  }
)

itineraryItemSchema.index({ itineraryDay: 1, itemOrder: 1 })
itineraryItemSchema.index({ trip: 1, itineraryDay: 1 })

module.exports = {
  ItineraryItem: mongoose.model('ItineraryItem', itineraryItemSchema),
  ITINERARY_ITEM_CATEGORIES,
}
