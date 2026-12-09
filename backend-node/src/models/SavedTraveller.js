const mongoose = require('mongoose')

const TRAVELLER_AGE_CATEGORIES = ['ADULT', 'CHILD', 'INFANT', 'SENIOR']

const savedTravellerSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Owner is required'],
    },
    fullName: {
      type: String,
      required: [true, 'Full name is required'],
      trim: true,
      minlength: [2, 'Full name must be at least 2 characters'],
      maxlength: [150, 'Full name must not exceed 150 characters'],
    },
    ageCategory: {
      type: String,
      enum: TRAVELLER_AGE_CATEGORIES,
      default: 'ADULT',
      required: true,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
  },
  {
    collection: 'saved_travellers',
    timestamps: true,
  }
)

savedTravellerSchema.index({ owner: 1, createdAt: -1 })

savedTravellerSchema.methods.toSafeJSON = function toSafeJSON() {
  return {
    id: this._id.toString(),
    fullName: this.fullName,
    ageCategory: this.ageCategory,
    notes: this.notes || '',
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  }
}

module.exports = {
  SavedTraveller: mongoose.model('SavedTraveller', savedTravellerSchema),
  TRAVELLER_AGE_CATEGORIES,
}
