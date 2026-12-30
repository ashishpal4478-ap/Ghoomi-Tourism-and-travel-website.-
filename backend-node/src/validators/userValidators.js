const { z } = require('zod')
const { normalizePhone } = require('../utils/normalize')
const { strictString, emailSchema, usernameSchema, phoneSchema, otpCodeSchema } = require('./common')

const optionalPhoneTransform = z
  .union([z.string(), z.null()])
  .transform((val) => (val === null ? '' : String(val).trim()))

const updateProfileSchema = z.object({
  name: strictString(120).refine((v) => v.length >= 2).optional(),
  username: usernameSchema.optional(),
  email: emailSchema.optional(),
  phone: optionalPhoneTransform
    .refine((val) => val === '' || Boolean(normalizePhone(val)), { message: 'Invalid mobile number.' })
    .transform((val) => (val === '' ? undefined : normalizePhone(val)))
    .optional(),
  preferences: z
    .object({
      preferredCity: strictString(100).optional(),
      travelStyle: z.enum(['relaxed', 'balanced', 'adventure', 'luxury', 'budget']).optional(),
      emergencyContactName: strictString(120).optional(),
      emergencyContactPhone: optionalPhoneTransform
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

const emailChangeRequestSchema = z.object({
  newEmail: emailSchema,
  currentPassword: z.string().min(1).max(256).optional(),
  stepUpOtp: otpCodeSchema.optional(),
})

const emailChangeVerifySchema = z.object({ otp: otpCodeSchema })

const phoneVerifyConfirmSchema = z.object({ otp: otpCodeSchema })

const savedTravellerSchema = z.object({
  fullName: strictString(150).refine((v) => v.length >= 2, {
    message: 'Full name must be at least 2 characters.',
  }),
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

module.exports = {
  updateProfileSchema,
  emailChangeRequestSchema,
  emailChangeVerifySchema,
  phoneVerifyConfirmSchema,
  savedTravellerSchema,
  updateSavedTravellerSchema,
  emergencyContactSchema,
  updateEmergencyContactSchema,
}
