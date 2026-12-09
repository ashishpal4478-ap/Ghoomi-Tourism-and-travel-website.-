const mongoose = require('mongoose')

const itineraryDaySchema = new mongoose.Schema(
  {
    trip: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Trip',
      required: [true, 'Trip reference is required'],
    },
    dayIndex: {
      type: Number,
      required: true,
      min: 1,
      max: 60,
      validate: {
        validator: Number.isInteger,
        message: 'dayIndex must be a whole number.',
      },
    },
    dayDate: {
      type: Date,
      required: [true, 'Day date is required'],
    },
    title: {
      type: String,
      trim: true,
      maxlength: 160,
      default: '',
    },
  },
  {
    collection: 'itinerary_days',
    timestamps: true,
  }
)

itineraryDaySchema.index({ trip: 1, dayIndex: 1 }, { unique: true, name: 'uniq_trip_day_index' })
itineraryDaySchema.index({ trip: 1, dayDate: 1 })

module.exports = mongoose.model('ItineraryDay', itineraryDaySchema)
