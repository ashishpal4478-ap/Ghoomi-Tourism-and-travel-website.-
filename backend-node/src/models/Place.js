const mongoose = require('mongoose')
const { isSafeIntegerMinor } = require('../utils/normalize')

const PLACE_CATEGORIES = ['ATTRACTION', 'RESTAURANT', 'ACTIVITY', 'OTHER']

const placeSchema = new mongoose.Schema(
  {
    destination: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Destination',
      required: [true, 'Destination reference is required'],
    },
    name: {
      type: String,
      required: [true, 'Place name is required'],
      trim: true,
      maxlength: 200,
    },
    category: {
      type: String,
      enum: PLACE_CATEGORIES,
      required: [true, 'Place category is required'],
    },
    addressLabel: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
    },
    latitude: {
      type: Number,
      min: -90,
      max: 90,
      default: null,
    },
    longitude: {
      type: Number,
      min: -180,
      max: 180,
      default: null,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: '',
    },
    sourceName: {
      type: String,
      trim: true,
      maxlength: 180,
      default: 'Curated editorial directory',
    },
    sourceUrl: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    infoVerifiedAt: {
      type: Date,
      default: null,
    },
    openingHours: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    estimatedCostMinor: {
      type: Number,
      min: 0,
      default: 0,
      validate: {
        validator: isSafeIntegerMinor,
        message: 'estimatedCostMinor must be a non-negative integer in paise.',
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
    active: {
      type: Boolean,
      default: true,
    },
  },
  {
    collection: 'places',
    timestamps: true,
  }
)

placeSchema.index({ destination: 1, active: 1, category: 1, name: 1 })
placeSchema.index({ active: 1, category: 1, name: 1 })
placeSchema.index({ name: 'text', description: 'text', addressLabel: 'text' }, { name: 'place_text_search' })

placeSchema.methods.toPublicJSON = function toPublicJSON() {
  const destId =
    this.destination && this.destination._id
      ? this.destination._id.toString()
      : this.destination
        ? this.destination.toString()
        : null

  return {
    id: this._id.toString(),
    destinationId: destId,
    name: this.name,
    category: this.category,
    addressLabel: this.addressLabel || '',
    latitude: this.latitude,
    longitude: this.longitude,
    description: this.description || '',
    sourceName: this.sourceName || '',
    sourceUrl: this.sourceUrl || '',
    infoVerifiedAt: this.infoVerifiedAt || null,
    openingHours: this.openingHours || null,
    estimatedCostMinor: this.estimatedCostMinor ?? 0,
    currency: this.currency || 'INR',
    active: Boolean(this.active),
    updatedAt: this.updatedAt,
  }
}

module.exports = {
  Place: mongoose.model('Place', placeSchema),
  PLACE_CATEGORIES,
}
