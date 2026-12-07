const mongoose = require('mongoose')

const paymentSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    booking: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
      required: true,
      index: true,
    },
    transactionRef: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    gateway: {
      type: String,
      required: true,
      trim: true,
      maxlength: 60,
    },
    amountPaise: {
      type: Number,
      required: true,
      min: 0,
    },
    currency: {
      type: String,
      default: 'INR',
      maxlength: 3,
    },
    status: {
      type: String,
      enum: ['INITIATED', 'VERIFIED', 'FAILED'],
      default: 'INITIATED',
    },
    verifiedAt: {
      type: Date,
      default: null,
    },
  },
  {
    collection: 'payments',
    timestamps: true,
  }
)

paymentSchema.index({ transactionRef: 1 }, { unique: true, name: 'uniq_payment_tx_ref' })

module.exports = mongoose.model('Payment', paymentSchema)
