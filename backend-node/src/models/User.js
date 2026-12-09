const mongoose = require('mongoose')
const { EMAIL_REGEX, USERNAME_REGEX, PHONE_E164_REGEX } = require('../utils/normalize')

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

const otpRecordSchema = new mongoose.Schema(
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
    username: {
      type: String,
      trim: true,
      lowercase: true,
      default: undefined,
      minlength: [4, 'Username must contain at least 4 characters'],
      maxlength: [20, 'Username cannot exceed 20 characters'],
      match: [USERNAME_REGEX, 'Use only letters, numbers, underscores and dots'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      trim: true,
      lowercase: true,
      maxlength: [254, 'Email must not exceed 254 characters'],
      match: [EMAIL_REGEX, 'Please enter a valid email address'],
    },
    phone: {
      type: String,
      trim: true,
      default: undefined,
      maxlength: [20, 'Mobile number must not exceed 20 characters'],
      match: [PHONE_E164_REGEX, 'Please enter a valid mobile number'],
    },
    phoneVerified: {
      type: Boolean,
      default: false,
    },
    phoneVerifiedAt: {
      type: Date,
      default: null,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    tokenVersion: {
      type: Number,
      default: 0,
      min: 0,
    },
    authProviders: {
      type: [String],
      enum: ['local', 'google'],
      default: ['local'],
    },
    googleSub: {
      type: String,
      trim: true,
      default: undefined,
    },
    emailVerifiedAt: {
      type: Date,
      default: null,
    },
    pendingEmail: {
      type: String,
      trim: true,
      lowercase: true,
      maxlength: [254, 'Email must not exceed 254 characters'],
      match: [EMAIL_REGEX, 'Please enter a valid email address'],
      default: undefined,
    },
    pendingEmailOtp: {
      type: otpRecordSchema,
      default: undefined,
    },
    emailChangeStepUpOtp: {
      type: otpRecordSchema,
      default: undefined,
    },
    avatarUrl: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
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
      type: otpRecordSchema,
      default: undefined,
    },
    signupOtp: {
      type: otpRecordSchema,
      default: undefined,
    },
    emailLoginOtp: {
      type: otpRecordSchema,
      default: undefined,
    },
    mobileOtp: {
      type: otpRecordSchema,
      default: undefined,
    },
    verificationStatus: {
      type: String,
      enum: ['VERIFIED', 'PENDING_EMAIL'],
      default: 'VERIFIED',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    mfa: {
      enabled: { type: Boolean, default: false },
      enrolledAt: { type: Date, default: null },
      lastUsedStep: { type: Number, default: -1, select: false },
      secretEncrypted: { type: String, select: false },
      pendingSecretEncrypted: { type: String, select: false },
      pendingCreatedAt: { type: Date, select: false },
      recoveryCodeHashes: { type: [String], default: [], select: false },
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
userSchema.index(
  { username: 1 },
  {
    unique: true,
    partialFilterExpression: { username: { $type: 'string' } },
    collation: { locale: 'en', strength: 2 },
    name: 'uniq_user_username',
  }
)
userSchema.index(
  { phone: 1 },
  {
    unique: true,
    partialFilterExpression: { phone: { $type: 'string' } },
    name: 'uniq_user_phone',
  }
)
userSchema.index(
  { googleSub: 1 },
  {
    unique: true,
    partialFilterExpression: { googleSub: { $type: 'string' } },
    name: 'uniq_user_google_sub',
  }
)
userSchema.index({ isActive: 1, role: 1 })

userSchema.methods.toSafeJSON = function toSafeJSON() {
  return {
    id: this._id.toString(),
    name: this.name,
    ...(this.username ? { username: this.username } : {}),
    email: this.email,
    phone: this.phone || '',
    phoneVerified: Boolean(this.phoneVerified && this.phoneVerifiedAt),
    accountType: this.accountType,
    role: this.role,
    authProviders: Array.isArray(this.authProviders) && this.authProviders.length > 0 ? this.authProviders : ['local'],
    emailVerified: Boolean(this.emailVerifiedAt),
    mfaEnabled: Boolean(this.mfa && this.mfa.enabled),
    verificationStatus: this.verificationStatus || 'VERIFIED',
    avatarUrl: this.avatarUrl || '',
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
