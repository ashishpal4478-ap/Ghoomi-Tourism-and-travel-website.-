const mongoose = require('mongoose')
const { PHONE_E164_REGEX } = require('../utils/normalize')

const emergencyContactSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Owner is required'],
    },
    contactName: {
      type: String,
      required: [true, 'Contact name is required'],
      trim: true,
      minlength: [2, 'Contact name must be at least 2 characters'],
      maxlength: [150, 'Contact name must not exceed 150 characters'],
    },
    contactPhoneE164: {
      type: String,
      required: [true, 'Contact phone is required'],
      trim: true,
      maxlength: 20,
      match: [PHONE_E164_REGEX, 'Please enter a valid E.164 mobile number'],
    },
    relationshipLabel: {
      type: String,
      trim: true,
      maxlength: 100,
      default: '',
    },
    verifiedAt: {
      type: Date,
      default: null,
    },
  },
  {
    collection: 'emergency_contacts',
    timestamps: true,
  }
)

emergencyContactSchema.index({ owner: 1, createdAt: -1 })
emergencyContactSchema.index({ owner: 1, contactPhoneE164: 1 })

emergencyContactSchema.methods.toSafeJSON = function toSafeJSON() {
  return {
    id: this._id.toString(),
    contactName: this.contactName,
    contactPhoneE164: this.contactPhoneE164,
    relationshipLabel: this.relationshipLabel || '',
    verifiedAt: this.verifiedAt || null,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  }
}

module.exports = mongoose.model('EmergencyContact', emergencyContactSchema)
