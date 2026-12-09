const express = require('express')

const { Provider } = require('../models/Provider')
const { Trip } = require('../models/Trip')
const Destination = require('../models/Destination')
const { Place } = require('../models/Place')
const { ItineraryItem } = require('../models/ItineraryItem')
const { TripBudgetItem } = require('../models/TripBudgetItem')
const tripRoutes = require('./tripRoutes')
const { requireDatabase } = require('../middleware/dbReady')
const { requireAuth } = require('../middleware/auth')
const { validateBody } = require('../middleware/validate')
const { manualStarterSchema } = require('../utils/schemas')

const router = express.Router()

const DEFAULT_PROVIDERS = [
  {
    code: 'GHOOMI_MANUAL_PLANNER',
    name: 'Ghoomi Manual Itinerary Starter',
    vertical: 'PLANNING',
    capabilityMode: 'PLANNING_ONLY',
    credentialsConfigured: true,
    supportsLiveQuotes: false,
    notes: 'Deterministic local planner and day scaffolding when AI and external booking APIs are disabled.',
    isActive: true,
  },
  {
    code: 'AI_PLANNER_PLACEHOLDER',
    name: 'AI Itinerary Generator',
    vertical: 'AI',
    capabilityMode: 'PLANNING_ONLY',
    credentialsConfigured: false,
    supportsLiveQuotes: false,
    notes: 'Disabled until AI provider keys and policy approval are configured.',
    isActive: true,
  },
  {
    code: 'FLIGHTS_SUPPLIER_PLACEHOLDER',
    name: 'Flights Aggregator',
    vertical: 'FLIGHT',
    capabilityMode: 'PLANNING_ONLY',
    credentialsConfigured: false,
    supportsLiveQuotes: false,
    notes: 'Live flight quotes and ticketing blocked pending partner credentials.',
    isActive: true,
  },
  {
    code: 'RAIL_SUPPLIER_PLACEHOLDER',
    name: 'Rail / IRCTC Partner',
    vertical: 'RAIL',
    capabilityMode: 'PLANNING_ONLY',
    credentialsConfigured: false,
    supportsLiveQuotes: false,
    notes: 'Authorized rail integration pending vendor approval.',
    isActive: true,
  },
  {
    code: 'STAYS_SUPPLIER_PLACEHOLDER',
    name: 'Hotels & Stays Directory',
    vertical: 'STAY',
    capabilityMode: 'PLANNING_ONLY',
    credentialsConfigured: false,
    supportsLiveQuotes: false,
    notes: 'Booking/rates blocked pending stay supplier credentials.',
    isActive: true,
  },
  {
    code: 'BUS_SUPPLIER_PLACEHOLDER',
    name: 'Intercity Bus Partner',
    vertical: 'BUS',
    capabilityMode: 'PLANNING_ONLY',
    credentialsConfigured: false,
    supportsLiveQuotes: false,
    notes: 'Planning-only placeholder until operator contract exists.',
    isActive: true,
  },
  {
    code: 'CAB_SUPPLIER_PLACEHOLDER',
    name: 'Local Cab & Transfer Partner',
    vertical: 'CAB',
    capabilityMode: 'PLANNING_ONLY',
    credentialsConfigured: false,
    supportsLiveQuotes: false,
    notes: 'Planning-only placeholder until cab aggregator keys exist.',
    isActive: true,
  },
]

async function seedProvidersIfEmpty() {
  const existing = await Provider.countDocuments({})
  if (existing > 0) return { upsertedCount: 0 }

  const ops = DEFAULT_PROVIDERS.map((p) => ({
    updateOne: {
      filter: { code: p.code },
      update: { $setOnInsert: p },
      upsert: true,
    },
  }))
  const res = await Provider.bulkWrite(ops)
  return { upsertedCount: res.upsertedCount || 0 }
}

router.get('/', requireDatabase, async (_req, res, next) => {
  try {
    await seedProvidersIfEmpty()
    const rows = await Provider.find({ isActive: true }).sort({ vertical: 1, code: 1 }).lean()

    const providers = rows.map((p) => ({
      code: p.code,
      name: p.name,
      vertical: p.vertical,
      capabilityMode: p.capabilityMode,
      credentialsConfigured: Boolean(p.credentialsConfigured),
      supportsLiveQuotes: Boolean(p.credentialsConfigured && p.supportsLiveQuotes),
      availableForLiveBooking: Boolean(
        p.credentialsConfigured && p.capabilityMode !== 'PLANNING_ONLY'
      ),
      notes: p.notes || '',
    }))

    return res.status(200).json({
      success: true,
      defaultCapabilityMode: 'PLANNING_ONLY',
      data: providers,
      providers,
    })
  } catch (err) {
    return next(err)
  }
})

router.post(
  '/manual-starter',
  requireDatabase,
  requireAuth,
  validateBody(manualStarterSchema),
  async (req, res, next) => {
    try {
      const body = req.validatedBody
      const startDate = tripRoutes.parseDateUtc(body.startDate)
      const endDate = tripRoutes.parseDateUtc(body.endDate)
      const dateCheck = tripRoutes.validateDateRange(startDate, endDate)
      if (!dateCheck.ok) {
        return res.status(400).json({ success: false, message: dateCheck.message })
      }

      let destDoc = null
      if (body.destinationSlug) {
        destDoc = await Destination.findOne({ slug: body.destinationSlug, active: true }).lean()
        if (!destDoc) {
          return res.status(404).json({ success: false, message: 'Destination not found.' })
        }
      }

      const destinationLabel =
        (body.destinationLabel || '').trim() || (destDoc ? destDoc.name : '')
      if (!destinationLabel) {
        return res.status(400).json({
          success: false,
          message: 'Either destinationSlug or destinationLabel is required.',
        })
      }

      const title =
        (body.title || '').trim() || `${destinationLabel} Manual Starter (${dateCheck.totalDays}D)`

      const trip = await Trip.create({
        owner: req.user._id,
        title,
        originLabel: body.originLabel,
        destinationLabel,
        destination: destDoc ? destDoc._id : null,
        startDate,
        endDate,
        travelerCount: body.travelerCount,
        status: 'DRAFT',
        planMode: body.planMode,
        targetBudgetMinor: body.targetBudgetMinor,
        currency: 'INR',
        ownVehicle: Boolean(body.ownVehicle),
        alreadyHaveStay: Boolean(body.alreadyHaveStay),
        preferences: {
          generatedBy: 'GHOOMI_MANUAL_PLANNER',
          capabilityMode: 'PLANNING_ONLY',
        },
        version: 1,
      })

      const days = await tripRoutes.buildDayScaffolding(trip._id, startDate, endDate)

      if (destDoc && days.length > 0) {
        const starterPlaces = await Place.find({ destination: destDoc._id, active: true })
          .sort({ name: 1 })
          .limit(3)
          .lean()

        if (starterPlaces.length > 0) {
          const itemDocs = starterPlaces.map((pl, idx) => ({
            trip: trip._id,
            itineraryDay: days[idx % days.length]._id,
            place: pl._id,
            itemOrder: Math.floor(idx / days.length) + 1,
            category: pl.category,
            title: pl.name,
            estimateMinor: pl.estimatedCostMinor ?? 0,
            currency: pl.currency || 'INR',
            notes: 'Starter catalog suggestion (indicative planning estimate only).',
          }))
          await ItineraryItem.insertMany(itemDocs)
        }
      }

      if (!body.alreadyHaveStay) {
        await TripBudgetItem.create({
          trip: trip._id,
          owner: req.user._id,
          category: 'STAY',
          label: 'Indicative Stay Placeholder (Manual Plan)',
          amountMinor: 0,
          quantity: 1,
          basis: 'PER_TRIP',
          currency: 'INR',
          notes: 'Update with actual stay quote when selected.',
          sourceType: 'MANUAL',
        })
      }

      const data = tripRoutes.formatTrip(trip, days)
      return res.status(201).json({
        success: true,
        capabilityMode: 'PLANNING_ONLY',
        message: 'Manual itinerary starter created in planning-only mode.',
        data,
        trip: data,
      })
    } catch (err) {
      return next(err)
    }
  }
)

module.exports = {
  router,
  DEFAULT_PROVIDERS,
  seedProvidersIfEmpty,
}
