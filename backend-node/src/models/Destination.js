const mongoose = require('mongoose')

const destinationSchema = new mongoose.Schema(
  {
    slug: {
      type: String,
      required: [true, 'Destination slug is required'],
      trim: true,
      lowercase: true,
      maxlength: 160,
      match: [/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must be lowercase alphanumeric hyphen-separated'],
    },
    name: {
      type: String,
      required: [true, 'Destination name is required'],
      trim: true,
      maxlength: 200,
    },
    stateRegion: {
      type: String,
      trim: true,
      maxlength: 150,
      default: '',
    },
    countryCode: {
      type: String,
      trim: true,
      uppercase: true,
      minlength: 2,
      maxlength: 2,
      default: 'IN',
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
    summary: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: '',
    },
    contentSource: {
      type: String,
      trim: true,
      maxlength: 300,
      default: 'Curated editorial directory',
    },
    imageLicenseRef: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
    },
    active: {
      type: Boolean,
      default: true,
    },
  },
  {
    collection: 'destinations',
    timestamps: true,
  }
)

destinationSchema.index({ slug: 1 }, { unique: true, name: 'uniq_destination_slug' })
destinationSchema.index({ active: 1, name: 1 })
destinationSchema.index({ name: 'text', stateRegion: 'text', summary: 'text' }, { name: 'destination_text_search' })

destinationSchema.methods.toPublicJSON = function toPublicJSON() {
  return {
    id: this._id.toString(),
    slug: this.slug,
    name: this.name,
    stateRegion: this.stateRegion || '',
    countryCode: this.countryCode || 'IN',
    latitude: this.latitude,
    longitude: this.longitude,
    summary: this.summary || '',
    contentSource: this.contentSource || '',
    imageLicenseRef: this.imageLicenseRef || '',
    active: Boolean(this.active),
    updatedAt: this.updatedAt,
  }
}

module.exports = mongoose.model('Destination', destinationSchema)
