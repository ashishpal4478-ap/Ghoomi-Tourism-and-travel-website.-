const { z } = require('zod')
const {
  strictString,
  emailSchema,
  usernameSchema,
  phoneSchema,
  strongPasswordSchema,
} = require('./common')

const otpSixDigits = z
  .string()
  .transform((v) => v.trim())
  .refine((v) => /^\d{6}$/.test(v))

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

const forgotPasswordSchema = z.object({ email: emailSchema })

const verifyOtpSchema = z.object({
  email: emailSchema,
  otp: otpSixDigits,
})

const resetPasswordSchema = z.object({
  newPassword: strongPasswordSchema,
})

const verifySignupOtpSchema = z.object({
  email: emailSchema,
  otp: otpSixDigits,
})

const resendSignupOtpSchema = z.object({ email: emailSchema })

const emailLoginSendSchema = z.object({ email: emailSchema })

const emailLoginVerifySchema = z.object({
  email: emailSchema,
  otp: otpSixDigits,
})

const mobileOtpSendSchema = z.object({ phone: phoneSchema })

const mobileOtpVerifySchema = z.object({
  phone: phoneSchema,
  otp: otpSixDigits,
})

const mfaCodeSchema = z.object({
  code: z.string().trim().min(6).max(32),
})

const mfaEnableSchema = z.object({
  totpCode: otpSixDigits,
})

const mfaDisableSchema = z.object({
  password: z.string().min(1).optional(),
  code: z.string().trim().min(6).max(32),
})

module.exports = {
  registerSchema,
  loginSchema,
  forgotPasswordSchema,
  verifyOtpSchema,
  resetPasswordSchema,
  verifySignupOtpSchema,
  resendSignupOtpSchema,
  emailLoginSendSchema,
  emailLoginVerifySchema,
  mobileOtpSendSchema,
  mobileOtpVerifySchema,
  mfaCodeSchema,
  mfaEnableSchema,
  mfaDisableSchema,
}
