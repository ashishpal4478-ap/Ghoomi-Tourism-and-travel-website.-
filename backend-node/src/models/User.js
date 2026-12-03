const mongoose = require('mongoose')

const businessDetailsSchema = new mongoose.Schema(
  {
    businessName: { type: String, trim: true, maxlength: 150 },
    businessType: { type: String, trim: true, maxlength: 120 },
    city: { type: String, trim: true, maxlength: 100 },
  },
  { _id: false }
)

const preferencesSchema = new mongoose.Schema(
  {
    preferredCity: { type: String, trim: true, maxlength: 100, default: '' },
    travelStyle: {
      type: String,
      enum: ['relaxed', 'balanced', 'adventure', 'luxury', 'budget'],
      default: 'balanced',
    },
    currency: { type: String, default: 'INR', maxlength: 3 },
    emergencyContactName: { type: String, trim: true, maxlength: 120, default: '' },
    emergencyContactPhone: { type: String, trim: true, maxlength: 20, default: '' },
  },
  { _id: false }
)

const passwordResetOtpSchema = new mongoose.Schema(
  {
    otpHash: { type: String, select: false },
    expiresAt: { type: Date },
    attempts: { type: Number, default: 0, min: 0 },
    used: { type: Boolean, default: false },
    lastSentAt: { type: Date },
  },
  { _id: false }
)

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [120, 'Name must not exceed 120 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      trim: true,
      lowercase: true,
      maxlength: [254, 'Email must not exceed 254 characters'],
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please enter a valid email address'],
    },
    phone: {
      type: String,
      required: [true, 'Mobile number is required'],
      trim: true,
      maxlength: [20, 'Mobile number must not exceed 20 characters'],
      match: [/^\+?[1-9]\d{9,14}$/, 'Please enter a valid mobile number'],
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    accountType: {
      type: String,
      enum: ['traveller', 'partner_application'],
      default: 'traveller',
      required: true,
    },
    role: {
      type: String,
      enum: ['USER', 'PARTNER_APPLICANT', 'ADMIN'],
      default: 'USER',
      required: true,
    },
    businessCategories: {
      type: [String],
      enum: ['hotels', 'restaurants', 'tours'],
      default: undefined,
    },
    businessDetails: {
      type: businessDetailsSchema,
      default: undefined,
    },
    preferences: {
      type: preferencesSchema,
      default: () => ({}),
    },
    passwordResetOtp: {
      type: passwordResetOtpSchema,
      default: undefined,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    lastLoginAt: {
      type: Date,
    },
  },
  {
    collection: 'users',
    timestamps: true,
  }
)

userSchema.index({ email: 1 }, { unique: true, name: 'uniq_user_email' })
userSchema.index({ phone: 1 }, { unique: true, name: 'uniq_user_phone' })

userSchema.methods.toSafeJSON = function toSafeJSON() {
  return {
    id: this._id.toString(),
    name: this.name,
    email: this.email,
    phone: this.phone,
    accountType: this.accountType,
    role: this.role,
    businessCategories: this.businessCategories || [],
    businessDetails: this.businessDetails || null,
    preferences: this.preferences || {
      preferredCity: '',
      travelStyle: 'balanced',
      currency: 'INR',
      emergencyContactName: '',
      emergencyContactPhone: '',
    },
    isActive: this.isActive,
    lastLoginAt: this.lastLoginAt || null,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  }
}

module.exports = mongoose.model('User', userSchema)
