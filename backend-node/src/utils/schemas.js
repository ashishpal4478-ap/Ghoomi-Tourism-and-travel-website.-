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
  createBookingSchema,
  createReviewSchema,
  createContactSchema,
}
