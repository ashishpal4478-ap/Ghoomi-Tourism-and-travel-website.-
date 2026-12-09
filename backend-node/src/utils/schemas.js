const { z } = require('zod')
const {
  normalizeEmail,
  isValidEmail,
  normalizeUsername,
  usernameValidationError,
  normalizePhone,
  passwordStrengthError,
  sanitizeText,
} = require('./normalize')

const strictString = (maxLen = 500) =>
  z.string().transform((val) => sanitizeText(val, maxLen))

const emailSchema = z
  .string()
  .transform((val) => normalizeEmail(val))
  .refine((val) => isValidEmail(val), { message: 'Invalid email address.' })

const usernameSchema = z
  .string()
  .transform((val) => normalizeUsername(val))
  .superRefine((val, ctx) => {
    const err = usernameValidationError(val)
    if (err) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: err })
    }
  })

const phoneSchema = z
  .string()
  .transform((val) => normalizePhone(val))
  .refine((val) => Boolean(val), { message: 'Invalid mobile number.' })

const strongPasswordSchema = z.string().superRefine((val, ctx) => {
  const err = passwordStrengthError(val)
  if (err) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: err })
  }
})

const registerSchema = z.object({
  name: strictString(120).refine((v) => v.length >= 2),
  username: usernameSchema.optional(),
  email: emailSchema,
  phone: phoneSchema,
  password: strongPasswordSchema,
  accountType: z.enum(['traveller', 'partner_application']).optional().default('traveller'),
  businessCategories: z.array(z.string()).optional(),
  businessDetails: z
    .object({
      businessName: strictString(150).optional(),
      businessType: strictString(120).optional(),
      city: strictString(100).optional(),
    })
    .optional(),
})

const loginSchema = z
  .object({
    identifier: z.string().trim().min(1).max(254).optional(),
    email: z.string().trim().min(1).max(254).optional(),
    password: z.string().min(1),
    rememberMe: z.boolean().optional().default(false),
  })
  .refine((data) => Boolean(data.identifier || data.email), {
    message: 'Invalid login credentials.',
  })

const forgotPasswordSchema = z.object({
  email: emailSchema,
})

const verifyOtpSchema = z.object({
  email: emailSchema,
  otp: z
    .string()
    .transform((v) => v.trim())
    .refine((v) => /^\d{6}$/.test(v)),
})

const resetPasswordSchema = z.object({
  newPassword: strongPasswordSchema,
})

const verifySignupOtpSchema = z.object({
  email: emailSchema,
  otp: z
    .string()
    .transform((v) => v.trim())
    .refine((v) => /^\d{6}$/.test(v)),
})

const resendSignupOtpSchema = z.object({
  email: emailSchema,
})

const emailLoginSendSchema = z.object({
  email: emailSchema,
})

const emailLoginVerifySchema = z.object({
  email: emailSchema,
  otp: z
    .string()
    .transform((v) => v.trim())
    .refine((v) => /^\d{6}$/.test(v)),
})

const mobileOtpSendSchema = z.object({
  phone: phoneSchema,
})

const mobileOtpVerifySchema = z.object({
  phone: phoneSchema,
  otp: z
    .string()
    .transform((v) => v.trim())
    .refine((v) => /^\d{6}$/.test(v)),
})

const updateProfileSchema = z.object({
  name: strictString(120).refine((v) => v.length >= 2).optional(),
  email: emailSchema.optional(),
  phone: z
    .union([z.string(), z.null()])
    .transform((val) => (val === null ? '' : String(val).trim()))
    .refine((val) => val === '' || Boolean(normalizePhone(val)), { message: 'Invalid mobile number.' })
    .transform((val) => (val === '' ? undefined : normalizePhone(val)))
    .optional(),
  preferences: z
    .object({
      preferredCity: strictString(100).optional(),
      travelStyle: z.enum(['relaxed', 'balanced', 'adventure', 'luxury', 'budget']).optional(),
      emergencyContactName: strictString(120).optional(),
      emergencyContactPhone: z
        .union([z.string(), z.null()])
        .transform((val) => (val === null ? '' : String(val).trim()))
        .refine((val) => val === '' || Boolean(normalizePhone(val)))
        .transform((val) => (val === '' ? '' : normalizePhone(val)))
        .optional(),
    })
    .optional(),
  businessDetails: z
    .object({
      businessName: strictString(150).optional(),
      businessType: strictString(120).optional(),
      city: strictString(100).optional(),
    })
    .optional(),
})

const createBookingSchema = z.object({
  packageId: z.string().trim().optional(),
  serviceName: strictString(180).refine((v) => v.length >= 1),
  serviceCategory: z.string().optional(),
  customerName: strictString(120).optional(),
  customerEmail: z
    .string()
    .transform((val) => normalizeEmail(val))
    .refine((val) => isValidEmail(val))
    .optional(),
  customerPhone: z
    .union([z.string(), z.number()])
    .transform((val) => normalizePhone(String(val)))
    .refine((val) => Boolean(val))
    .optional(),
  travelDate: z.union([z.string(), z.date()]),
  pickupLocation: strictString(160).optional().default(''),
  destination: strictString(160).refine((v) => v.length >= 1),
  travellerCount: z
    .preprocess((v) => (v === undefined ? 1 : Number(v)), z.number().int().min(1).max(30))
    .default(1),
  passengers: z
    .array(
      z.object({
        name: z.string().optional(),
        age: z.union([z.number(), z.string()]).optional(),
        category: z.string().optional(),
      })
    )
    .max(30)
    .optional(),
  notes: strictString(1000).optional().default(''),
  idempotencyKey: z.string().transform((v) => v.trim().slice(0, 120)).optional(),
})

const createReviewSchema = z.object({
  packageId: z.string().trim().optional(),
  destinationOrService: strictString(160).refine((v) => v.length >= 1),
  rating: z.preprocess((v) => Number(v), z.number().int().min(1).max(5)),
  title: strictString(140).optional().default(''),
  comment: strictString(1500).refine((v) => v.length >= 5),
})

const createContactSchema = z.object({
  name: strictString(120).refine((v) => v.length >= 2),
  email: emailSchema,
  phone: phoneSchema,
  subject: strictString(160).optional().default('General Inquiry'),
  message: strictString(2000).refine((v) => v.length >= 5),
})

const nonNegativeMinorInt = z
  .number()
  .int({ message: 'Monetary amount must be an integer in paise.' })
  .min(0)
  .refine((v) => Number.isSafeInteger(v))

const SAFE_PREF_KEY_REGEX = /^[a-zA-Z0-9_-]{1,64}$/

function sanitizeBoundedPreferences(raw) {
  if (typeof raw === 'string') {
    const cleaned = sanitizeText(raw, 4000)
    return { ok: true, value: cleaned }
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, message: 'Trip preferences must be text or a bounded JSON object.' }
  }

  function sanitizeNode(node, depth) {
    if (node === null || typeof node === 'boolean') return { ok: true, value: node }
    if (typeof node === 'number') {
      return Number.isFinite(node)
        ? { ok: true, value: node }
        : { ok: false, message: 'Trip preferences contain an invalid number.' }
    }
    if (typeof node === 'string') {
      return { ok: true, value: sanitizeText(node, 500) }
    }
    if (Array.isArray(node)) {
      if (depth >= 2) {
        return { ok: false, message: 'Trip preferences exceed maximum nesting depth.' }
      }
      if (node.length > 25) {
        return { ok: false, message: 'Trip preferences array exceeds maximum length.' }
      }
      const outArr = []
      for (const item of node) {
        if (item !== null && typeof item === 'object') {
          return { ok: false, message: 'Trip preferences arrays may only contain scalar values.' }
        }
        const res = sanitizeNode(item, depth + 1)
        if (!res.ok) return res
        outArr.push(res.value)
      }
      return { ok: true, value: outArr }
    }
    if (typeof node === 'object') {
      if (depth >= 2) {
        return { ok: false, message: 'Trip preferences exceed maximum nesting depth.' }
      }
      const entries = Object.entries(node)
      if (entries.length > 25) {
        return { ok: false, message: 'Trip preferences object has too many keys.' }
      }
      const outObj = {}
      for (const [k, v] of entries) {
        if (
          k.startsWith('$') ||
          k.includes('.') ||
          k === '__proto__' ||
          k === 'constructor' ||
          k === 'prototype' ||
          !SAFE_PREF_KEY_REGEX.test(k)
        ) {
          return { ok: false, message: 'Trip preferences contain disallowed key names.' }
        }
        const res = sanitizeNode(v, depth + 1)
        if (!res.ok) return res
        outObj[k] = res.value
      }
      return { ok: true, value: outObj }
    }
    return { ok: false, message: 'Trip preferences contain unsupported value types.' }
  }

  const sanitized = sanitizeNode(raw, 0)
  if (!sanitized.ok) return sanitized

  try {
    if (Buffer.byteLength(JSON.stringify(sanitized.value), 'utf8') > 4096) {
      return { ok: false, message: 'Trip preferences exceed the 4 KB limit.' }
    }
  } catch {
    return { ok: false, message: 'Trip preferences could not be serialized.' }
  }

  return sanitized
}

const tripPreferencesValueSchema = z.unknown().transform((val, ctx) => {
  const res = sanitizeBoundedPreferences(val)
  if (!res.ok) {
    ctx.addIssue({ code: 'custom', message: res.message })
    return z.NEVER
  }
  return res.value
})

const createTripSchema = z.object({
  title: strictString(180).refine((v) => v.length >= 1, { message: 'Trip title is required.' }),
  originLabel: strictString(160).refine((v) => v.length >= 1, { message: 'Origin is required.' }),
  destinationLabel: strictString(160).refine((v) => v.length >= 1, { message: 'Destination is required.' }),
  destinationId: z.string().trim().optional().nullable(),
  startDate: z.union([z.string(), z.date()]),
  endDate: z.union([z.string(), z.date()]),
  timezone: strictString(80).optional(),
  travelerCount: z.number().int().min(1).max(30).optional().default(1),
  planMode: z.enum(['BUDGET', 'BALANCED', 'COMFORT', 'CUSTOM']).optional(),
  targetBudgetMinor: nonNegativeMinorInt.optional(),
  currency: z.string().trim().toUpperCase().length(3).optional(),
  ownVehicle: z.boolean().optional().default(false),
  alreadyHaveStay: z.boolean().optional().default(false),
  preferences: tripPreferencesValueSchema.optional(),
})

const updateTripSchema = z.object({
  version: z.number().int().min(1).optional(),
  title: strictString(180).refine((v) => v.length >= 1).optional(),
  originLabel: strictString(160).refine((v) => v.length >= 1).optional(),
  destinationLabel: strictString(160).refine((v) => v.length >= 1).optional(),
  destinationId: z.string().trim().optional().nullable(),
  startDate: z.union([z.string(), z.date()]).optional(),
  endDate: z.union([z.string(), z.date()]).optional(),
  timezone: strictString(80).optional(),
  travelerCount: z.number().int().min(1).max(30).optional(),
  planMode: z.enum(['BUDGET', 'BALANCED', 'COMFORT', 'CUSTOM']).optional(),
  status: z.enum(['DRAFT', 'PLANNED', 'ACTIVE', 'COMPLETED', 'CANCELLED']).optional(),
  targetBudgetMinor: nonNegativeMinorInt.optional(),
  currency: z.string().trim().toUpperCase().length(3).optional(),
  ownVehicle: z.boolean().optional(),
  alreadyHaveStay: z.boolean().optional(),
  preferences: tripPreferencesValueSchema.optional(),
})

const tripPreferencesSchema = z.object({
  version: z.number().int().min(1).optional(),
  planMode: z.enum(['BUDGET', 'BALANCED', 'COMFORT', 'CUSTOM']).optional(),
  targetBudgetMinor: nonNegativeMinorInt.optional(),
  ownVehicle: z.boolean().optional(),
  alreadyHaveStay: z.boolean().optional(),
  preferences: tripPreferencesValueSchema.optional(),
})

const otpCodeSchema = z
  .string()
  .transform((v) => v.trim())
  .refine((v) => /^\d{6}$/.test(v), { message: 'Enter a valid 6-digit verification code.' })

const emailChangeRequestSchema = z.object({
  newEmail: emailSchema,
  currentPassword: z.string().min(1).max(256).optional(),
  stepUpOtp: otpCodeSchema.optional(),
})

const emailChangeVerifySchema = z.object({
  otp: otpCodeSchema,
})

const phoneVerifyConfirmSchema = z.object({
  otp: otpCodeSchema,
})

const createItineraryItemSchema = z.object({
  placeId: z.string().trim().optional().nullable(),
  category: z.enum(['ATTRACTION', 'RESTAURANT', 'ACTIVITY', 'TRANSIT', 'STAY', 'OTHER']).optional(),
  title: strictString(200).optional(),
  plannedStart: strictString(40).optional(),
  plannedEnd: strictString(40).optional(),
  notes: strictString(1000).optional(),
  estimateMinor: nonNegativeMinorInt.optional().default(0),
  currency: z.string().trim().toUpperCase().length(3).optional(),
  itemOrder: z.number().int().min(1).max(500).optional(),
})

const updateItineraryItemSchema = z.object({
  category: z.enum(['ATTRACTION', 'RESTAURANT', 'ACTIVITY', 'TRANSIT', 'STAY', 'OTHER']).optional(),
  title: strictString(200).refine((v) => v.length >= 1).optional(),
  plannedStart: strictString(40).optional(),
  plannedEnd: strictString(40).optional(),
  notes: strictString(1000).optional(),
  estimateMinor: nonNegativeMinorInt.optional(),
  currency: z.string().trim().toUpperCase().length(3).optional(),
  itemOrder: z.number().int().min(1).max(500).optional(),
})

const savedTravellerSchema = z.object({
  fullName: strictString(150).refine((v) => v.length >= 2, { message: 'Full name must be at least 2 characters.' }),
  ageCategory: z.enum(['ADULT', 'CHILD', 'INFANT', 'SENIOR']).optional().default('ADULT'),
  notes: strictString(1000).optional().default(''),
})

const updateSavedTravellerSchema = savedTravellerSchema.partial()

const emergencyContactSchema = z.object({
  contactName: strictString(150).refine((v) => v.length >= 2, {
    message: 'Contact name must be at least 2 characters.',
  }),
  contactPhoneE164: phoneSchema,
  relationshipLabel: strictString(100).optional().default(''),
})

const updateEmergencyContactSchema = emergencyContactSchema.partial()

const createBudgetItemSchema = z.object({
  category: z.enum(['TRANSPORT', 'STAY', 'FOOD', 'ACTIVITIES', 'LOCAL_TRANSIT', 'MISC']).optional().default('MISC'),
  label: strictString(180).refine((v) => v.length >= 1, { message: 'Budget item label is required.' }),
  amountMinor: nonNegativeMinorInt,
  quantity: z.number().int().min(1).max(100).optional().default(1),
  basis: z.enum(['PER_TRIP', 'PER_PERSON', 'PER_NIGHT', 'PER_DAY']).optional().default('PER_TRIP'),
  currency: z.string().trim().toUpperCase().length(3).optional().default('INR'),
  notes: strictString(500).optional().default(''),
})

const updateBudgetItemSchema = createBudgetItemSchema.partial()

const adminContactStatusSchema = z.object({
  status: z.enum(['NEW', 'IN_REVIEW', 'RESOLVED']),
})

const adminUserStatusSchema = z.object({
  isActive: z.boolean(),
})

const adminProviderUpdateSchema = z.object({
  notes: strictString(500).optional(),
  isActive: z.boolean().optional(),
})

const manualStarterSchema = z.object({
  title: strictString(180).optional(),
  originLabel: strictString(160).refine((v) => v.length >= 1, { message: 'Origin is required.' }),
  destinationSlug: z.string().trim().toLowerCase().max(160).optional(),
  destinationLabel: strictString(160).optional(),
  startDate: z.union([z.string(), z.date()]),
  endDate: z.union([z.string(), z.date()]),
  travelerCount: z.number().int().min(1).max(30).optional().default(1),
  planMode: z.enum(['BUDGET', 'BALANCED', 'COMFORT', 'CUSTOM']).optional().default('BALANCED'),
  targetBudgetMinor: nonNegativeMinorInt.optional().default(0),
  ownVehicle: z.boolean().optional().default(false),
  alreadyHaveStay: z.boolean().optional().default(false),
})

module.exports = {
  registerSchema,
  loginSchema,
  forgotPasswordSchema,
  verifyOtpSchema,
  verifySignupOtpSchema,
  resendSignupOtpSchema,
  emailLoginSendSchema,
  emailLoginVerifySchema,
  mobileOtpSendSchema,
  mobileOtpVerifySchema,
  resetPasswordSchema,
  updateProfileSchema,
  emailChangeRequestSchema,
  emailChangeVerifySchema,
  phoneVerifyConfirmSchema,
  createBookingSchema,
  createReviewSchema,
  createContactSchema,
  createTripSchema,
  updateTripSchema,
  tripPreferencesSchema,
  createItineraryItemSchema,
  updateItineraryItemSchema,
  savedTravellerSchema,
  updateSavedTravellerSchema,
  emergencyContactSchema,
  updateEmergencyContactSchema,
  createBudgetItemSchema,
  updateBudgetItemSchema,
  adminContactStatusSchema,
  adminUserStatusSchema,
  adminProviderUpdateSchema,
  manualStarterSchema,
}
