const mongoose = require('mongoose')

const passengerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    age: { type: Number, min: 0, max: 120 },
    category: {
      type: String,
      enum: ['ADULT', 'CHILD', 'INFANT', 'SENIOR'],
      default: 'ADULT',
    },
  },
  { _id: false }
)

const bookingSchema = new mongoose.Schema(
  {
    bookingCode: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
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
    serviceName: {
      type: String,
      required: [true, 'Selected service or package is required'],
      trim: true,
      maxlength: 180,
    },
    serviceCategory: {
      type: String,
      enum: ['holiday', 'hotel', 'transport', 'tour', 'restaurant'],
      default: 'holiday',
    },
    customerName: {
      type: String,
      required: [true, 'Customer name is required'],
      trim: true,
      maxlength: 120,
    },
    customerEmail: {
      type: String,
      required: [true, 'Customer email is required'],
      trim: true,
      lowercase: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Invalid customer email'],
    },
    customerPhone: {
      type: String,
      required: [true, 'Customer phone is required'],
      trim: true,
      match: [/^\+?[1-9]\d{9,14}$/, 'Invalid customer phone'],
    },
    travelDate: {
      type: Date,
      required: [true, 'Travel date is required'],
    },
    pickupLocation: {
      type: String,
      trim: true,
      maxlength: 160,
      default: '',
    },
    destination: {
      type: String,
      required: [true, 'Destination is required'],
      trim: true,
      maxlength: 160,
    },
    travellerCount: {
      type: Number,
      required: true,
      min: [1, 'At least 1 traveller is required'],
      max: [30, 'Traveller count cannot exceed 30'],
      default: 1,
    },
    passengers: {
      type: [passengerSchema],
      default: [],
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    status: {
      type: String,
      enum: ['PENDING_REVIEW', 'CONFIRMED_BY_PROVIDER', 'CANCELLED'],
      default: 'PENDING_REVIEW',
    },
    paymentStatus: {
      type: String,
      enum: ['UNPAID', 'VERIFIED_PAID', 'FAILED'],
      default: 'UNPAID',
    },
    idempotencyKey: {
      type: String,
      trim: true,
      maxlength: 120,
      default: undefined,
    },
  },
  {
    collection: 'bookings',
    timestamps: true,
  }
)

bookingSchema.index({ bookingCode: 1 }, { unique: true, name: 'uniq_booking_code' })
bookingSchema.index(
  { user: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: 'string' } },
    name: 'uniq_user_idempotency_key',
  }
)
bookingSchema.index({ user: 1, serviceName: 1, destination: 1, travelDate: 1, status: 1 })

module.exports = mongoose.model('Booking', bookingSchema)
