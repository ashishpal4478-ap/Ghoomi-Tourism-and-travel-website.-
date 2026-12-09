const { z } = require('zod')
const { normalizeEmail, isValidEmail, normalizePhone } = require('../utils/normalize')
const { strictString, emailSchema, phoneSchema } = require('./common')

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
  createBookingSchema,
  createReviewSchema,
  createContactSchema,
}
