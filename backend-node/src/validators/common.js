const { z } = require('zod')
const {
  normalizeEmail,
  isValidEmail,
  normalizeUsername,
  usernameValidationError,
  normalizePhone,
  passwordStrengthError,
  sanitizeText,
} = require('../utils/normalize')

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

const otpCodeSchema = z
  .string()
  .transform((v) => v.trim())
  .refine((v) => /^\d{6}$/.test(v), { message: 'Enter a valid 6-digit verification code.' })

const nonNegativeMinorInt = z
  .number()
  .int({ message: 'Monetary amount must be an integer in paise.' })
  .min(0)
  .refine((v) => Number.isSafeInteger(v))

module.exports = {
  strictString,
  emailSchema,
  usernameSchema,
  phoneSchema,
  strongPasswordSchema,
  otpCodeSchema,
  nonNegativeMinorInt,
}
