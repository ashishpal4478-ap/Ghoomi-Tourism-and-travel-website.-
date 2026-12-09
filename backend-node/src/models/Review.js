const mongoose = require('mongoose')

const reviewSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    packageId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Package',
      default: null,
    },
    destinationOrService: {
      type: String,
      required: [true, 'Destination or service name is required'],
      trim: true,
      maxlength: 160,
    },
    rating: {
      type: Number,
      required: [true, 'Rating is required'],
      min: [1, 'Rating must be between 1 and 5'],
      max: [5, 'Rating must be between 1 and 5'],
    },
    title: {
      type: String,
      trim: true,
      maxlength: 140,
      default: '',
    },
    comment: {
      type: String,
      required: [true, 'Review text is required'],
      trim: true,
      minlength: [5, 'Review text must be at least 5 characters'],
      maxlength: [1500, 'Review text must not exceed 1500 characters'],
    },
  },
  {
    collection: 'reviews',
    timestamps: true,
  }
)

reviewSchema.index({ createdAt: -1 })
reviewSchema.index({ packageId: 1, createdAt: -1 })

module.exports = mongoose.model('Review', reviewSchema)
