const { z } = require('zod')
const { sanitizeText } = require('../utils/normalize')
const { strictString, nonNegativeMinorInt } = require('./common')

const SAFE_PREF_KEY_REGEX = /^[a-zA-Z0-9_-]{1,64}$/

function sanitizeBoundedPreferences(raw) {
  if (typeof raw === 'string') {
    return { ok: true, value: sanitizeText(raw, 4000) }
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
  destinationLabel: strictString(160).refine((v) => v.length >= 1, {
    message: 'Destination is required.',
  }),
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
  createTripSchema,
  updateTripSchema,
  tripPreferencesSchema,
  createItineraryItemSchema,
  updateItineraryItemSchema,
  createBudgetItemSchema,
  updateBudgetItemSchema,
  manualStarterSchema,
}
