const express = require('express')
const mongoose = require('mongoose')

const { Trip, TRIP_STATUSES } = require('../models/Trip')
const ItineraryDay = require('../models/ItineraryDay')
const { ItineraryItem, ITINERARY_ITEM_CATEGORIES } = require('../models/ItineraryItem')
const { TripBudgetItem } = require('../models/TripBudgetItem')
const Destination = require('../models/Destination')
const { Place } = require('../models/Place')
const { computeTripBudgetSummary } = require('../utils/budgetCalc')
const { requireDatabase } = require('../middleware/dbReady')
const { requireAuth } = require('../middleware/auth')
const { validateBody } = require('../middleware/validate')
const {
  createTripSchema,
  updateTripSchema,
  tripPreferencesSchema,
  createItineraryItemSchema,
  updateItineraryItemSchema,
  createBudgetItemSchema,
  updateBudgetItemSchema,
} = require('../utils/schemas')

const router = express.Router()

const MS_PER_DAY = 24 * 60 * 60 * 1000
const MAX_TRIP_DAYS = 60

function parseDateUtc(raw) {
  if (raw === undefined || raw === null || raw === '') return null
  const d = new Date(raw)
  if (Number.isNaN(d.getTime())) return null
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
}

function validateDateRange(startDate, endDate) {
  if (!startDate || !endDate) {
    return { ok: false, message: 'Start date and end date are required.' }
  }
  if (endDate.getTime() < startDate.getTime()) {
    return { ok: false, message: 'End date cannot be earlier than start date.' }
  }
  const totalDays = Math.floor((endDate.getTime() - startDate.getTime()) / MS_PER_DAY) + 1
  if (totalDays > MAX_TRIP_DAYS) {
    return { ok: false, message: `Trip duration cannot exceed ${MAX_TRIP_DAYS} days.` }
  }
  return { ok: true, totalDays }
}

function formatDay(dayDoc) {
  return {
    id: dayDoc._id.toString(),
    tripId: dayDoc.trip.toString(),
    dayIndex: dayDoc.dayIndex,
    dayDate: dayDoc.dayDate.toISOString().slice(0, 10),
    title: dayDoc.title || `Day ${dayDoc.dayIndex}`,
  }
}

function formatTrip(tripDoc, dayDocs = null) {
  return {
    id: tripDoc._id.toString(),
    title: tripDoc.title,
    originLabel: tripDoc.originLabel,
    destinationLabel: tripDoc.destinationLabel,
    destinationId: tripDoc.destination ? tripDoc.destination.toString() : null,
    startDate: tripDoc.startDate.toISOString().slice(0, 10),
    endDate: tripDoc.endDate.toISOString().slice(0, 10),
    timezone: tripDoc.timezone || 'Asia/Kolkata',
    travelerCount: tripDoc.travelerCount,
    status: tripDoc.status,
    planMode: tripDoc.planMode,
    targetBudgetMinor: tripDoc.targetBudgetMinor ?? 0,
    currency: tripDoc.currency || 'INR',
    ownVehicle: Boolean(tripDoc.ownVehicle),
    alreadyHaveStay: Boolean(tripDoc.alreadyHaveStay),
    preferences: tripDoc.preferences ?? '',
    version: tripDoc.version,
    createdAt: tripDoc.createdAt,
    updatedAt: tripDoc.updatedAt,
    ...(Array.isArray(dayDocs) ? { days: dayDocs.map(formatDay) } : {}),
  }
}

function formatItem(itemDoc) {
  return {
    id: itemDoc._id.toString(),
    tripId: itemDoc.trip.toString(),
    dayId: itemDoc.itineraryDay.toString(),
    placeId: itemDoc.place ? itemDoc.place.toString() : null,
    itemOrder: itemDoc.itemOrder,
    category: itemDoc.category,
    title: itemDoc.title,
    plannedStart: itemDoc.plannedStart || '',
    plannedEnd: itemDoc.plannedEnd || '',
    notes: itemDoc.notes || '',
    estimateMinor: itemDoc.estimateMinor ?? 0,
    currency: itemDoc.currency || 'INR',
    createdAt: itemDoc.createdAt,
    updatedAt: itemDoc.updatedAt,
  }
}

async function buildDayScaffolding(tripId, startDate, endDate) {
  const totalDays = Math.floor((endDate.getTime() - startDate.getTime()) / MS_PER_DAY) + 1
  const docs = []
  for (let i = 0; i < totalDays; i += 1) {
    const dayDate = new Date(startDate.getTime() + i * MS_PER_DAY)
    const dayIndex = i + 1
    docs.push({
      trip: tripId,
      dayIndex,
      dayDate,
      title: `Day ${dayIndex}`,
    })
  }
  return ItineraryDay.insertMany(docs)
}

async function findOwnedTrip(tripId, ownerId) {
  if (!mongoose.Types.ObjectId.isValid(tripId)) return null
  return Trip.findOne({ _id: tripId, owner: ownerId })
}

async function findOwnedTripDay(tripId, dayId, ownerId) {
  const trip = await findOwnedTrip(tripId, ownerId)
  if (!trip) return { trip: null, day: null }
  if (!mongoose.Types.ObjectId.isValid(dayId)) return { trip, day: null }
  const day = await ItineraryDay.findOne({ _id: dayId, trip: trip._id })
  return { trip, day }
}

async function resolveOptionalDestinationId(rawDestId) {
  if (rawDestId === undefined || rawDestId === null || rawDestId === '') {
    return { ok: true, destinationId: null }
  }
  const normalized = String(rawDestId).trim()
  if (!mongoose.Types.ObjectId.isValid(normalized)) {
    return { ok: false, status: 400, message: 'Invalid destination ID.' }
  }
  const exists = await Destination.findOne({ _id: normalized, active: true }).select('_id').lean()
  if (!exists) {
    return { ok: false, status: 404, message: 'Destination not found.' }
  }
  return { ok: true, destinationId: exists._id }
}

router.post('/', requireDatabase, requireAuth, validateBody(createTripSchema), async (req, res, next) => {
  try {
    const body = req.validatedBody
    const startDate = parseDateUtc(body.startDate)
    const endDate = parseDateUtc(body.endDate)
    const dateCheck = validateDateRange(startDate, endDate)
    if (!dateCheck.ok) {
      return res.status(400).json({ success: false, message: dateCheck.message })
    }

    const destCheck = await resolveOptionalDestinationId(body.destinationId)
    if (!destCheck.ok) {
      return res.status(destCheck.status).json({ success: false, message: destCheck.message })
    }

    const trip = await Trip.create({
      owner: req.user._id,
      title: body.title,
      originLabel: body.originLabel,
      destinationLabel: body.destinationLabel,
      destination: destCheck.destinationId,
      startDate,
      endDate,
      timezone: body.timezone || 'Asia/Kolkata',
      travelerCount: body.travelerCount,
      status: 'DRAFT',
      planMode: body.planMode || 'BALANCED',
      targetBudgetMinor: body.targetBudgetMinor ?? 0,
      currency: body.currency || 'INR',
      ownVehicle: Boolean(body.ownVehicle),
      alreadyHaveStay: Boolean(body.alreadyHaveStay),
      preferences: body.preferences ?? '',
      version: 1,
    })

    const days = await buildDayScaffolding(trip._id, startDate, endDate)
    const data = formatTrip(trip, days)

    return res.status(201).json({
      success: true,
      message: 'Trip created successfully.',
      data,
      trip: data,
    })
  } catch (err) {
    return next(err)
  }
})

router.get('/', requireDatabase, requireAuth, async (req, res, next) => {
  try {
    const filter = { owner: req.user._id }
    if (typeof req.query.status === 'string' && req.query.status.trim()) {
      const normalizedStatus = req.query.status.trim().toUpperCase()
      if (!TRIP_STATUSES.includes(normalizedStatus)) {
        return res.status(400).json({ success: false, message: 'Invalid trip status filter.' })
      }
      filter.status = normalizedStatus
    }

    const trips = await Trip.find(filter).sort({ updatedAt: -1 }).lean()
    const data = trips.map((t) => formatTrip(t, null))
    return res.status(200).json({
      success: true,
      data,
      trips: data,
    })
  } catch (err) {
    return next(err)
  }
})

router.get('/:id', requireDatabase, requireAuth, async (req, res, next) => {
  try {
    const trip = await findOwnedTrip(req.params.id, req.user._id)
    if (!trip) {
      return res.status(404).json({ success: false, message: 'Trip not found.' })
    }

    const days = await ItineraryDay.find({ trip: trip._id }).sort({ dayIndex: 1 }).lean()
    const data = formatTrip(trip, days)
    return res.status(200).json({
      success: true,
      data,
      trip: data,
    })
  } catch (err) {
    return next(err)
  }
})

async function handleTripUpdate(req, res, next) {
  try {
    const body = req.validatedBody
    const trip = await findOwnedTrip(req.params.id, req.user._id)
    if (!trip) {
      return res.status(404).json({ success: false, message: 'Trip not found.' })
    }

    if (body.version !== undefined && body.version !== trip.version) {
      return res.status(409).json({
        success: false,
        code: 'VERSION_CONFLICT',
        message: `Trip version conflict. Expected version ${trip.version}, received ${body.version}.`,
      })
    }

    const newStart = body.startDate !== undefined ? parseDateUtc(body.startDate) : trip.startDate
    const newEnd = body.endDate !== undefined ? parseDateUtc(body.endDate) : trip.endDate
    if (body.startDate !== undefined || body.endDate !== undefined) {
      const dateCheck = validateDateRange(newStart, newEnd)
      if (!dateCheck.ok) {
        return res.status(400).json({ success: false, message: dateCheck.message })
      }
    }

    const updates = {}
    if (body.title !== undefined) updates.title = body.title
    if (body.originLabel !== undefined) updates.originLabel = body.originLabel
    if (body.destinationLabel !== undefined) updates.destinationLabel = body.destinationLabel
    if (body.timezone !== undefined) updates.timezone = body.timezone
    if (body.travelerCount !== undefined) updates.travelerCount = body.travelerCount
    if (body.planMode !== undefined) updates.planMode = body.planMode
    if (body.status !== undefined) updates.status = body.status
    if (body.targetBudgetMinor !== undefined) updates.targetBudgetMinor = body.targetBudgetMinor
    if (body.currency !== undefined) updates.currency = body.currency
    if (body.ownVehicle !== undefined) updates.ownVehicle = body.ownVehicle
    if (body.alreadyHaveStay !== undefined) updates.alreadyHaveStay = body.alreadyHaveStay
    if (body.preferences !== undefined) updates.preferences = body.preferences

    if (body.destinationId !== undefined) {
      const destCheck = await resolveOptionalDestinationId(body.destinationId)
      if (!destCheck.ok) {
        return res.status(destCheck.status).json({ success: false, message: destCheck.message })
      }
      updates.destination = destCheck.destinationId
    }

    const datesChanged =
      newStart.getTime() !== trip.startDate.getTime() || newEnd.getTime() !== trip.endDate.getTime()
    if (datesChanged) {
      updates.startDate = newStart
      updates.endDate = newEnd
    }

    const updatedTrip = await Trip.findOneAndUpdate(
      { _id: trip._id, owner: req.user._id, version: trip.version },
      { $set: updates, $inc: { version: 1 } },
      { returnDocument: 'after' }
    )

    if (!updatedTrip) {
      return res.status(409).json({
        success: false,
        code: 'VERSION_CONFLICT',
        message: 'Trip was updated concurrently. Please refresh and try again.',
      })
    }

    let days
    if (datesChanged) {
      await ItineraryItem.deleteMany({ trip: updatedTrip._id })
      await ItineraryDay.deleteMany({ trip: updatedTrip._id })
      days = await buildDayScaffolding(updatedTrip._id, newStart, newEnd)
    } else {
      days = await ItineraryDay.find({ trip: updatedTrip._id }).sort({ dayIndex: 1 }).lean()
    }

    const data = formatTrip(updatedTrip, days)
    return res.status(200).json({
      success: true,
      message: 'Trip updated successfully.',
      data,
      trip: data,
    })
  } catch (err) {
    return next(err)
  }
}

router.patch('/:id', requireDatabase, requireAuth, validateBody(updateTripSchema), handleTripUpdate)
router.put('/:id', requireDatabase, requireAuth, validateBody(updateTripSchema), handleTripUpdate)

router.get('/:id/preferences', requireDatabase, requireAuth, async (req, res, next) => {
  try {
    const trip = await findOwnedTrip(req.params.id, req.user._id)
    if (!trip) {
      return res.status(404).json({ success: false, message: 'Trip not found.' })
    }
    const days = await ItineraryDay.find({ trip: trip._id }).sort({ dayIndex: 1 }).lean()
    const data = formatTrip(trip, days)
    return res.status(200).json({
      success: true,
      data,
      trip: data,
    })
  } catch (err) {
    return next(err)
  }
})

router.put(
  '/:id/preferences',
  requireDatabase,
  requireAuth,
  validateBody(tripPreferencesSchema),
  async (req, res, next) => {
    try {
      const body = req.validatedBody
      const trip = await findOwnedTrip(req.params.id, req.user._id)
      if (!trip) {
        return res.status(404).json({ success: false, message: 'Trip not found.' })
      }

      if (body.version !== undefined && body.version !== trip.version) {
        return res.status(409).json({
          success: false,
          code: 'VERSION_CONFLICT',
          message: `Trip version conflict. Expected version ${trip.version}, received ${body.version}.`,
        })
      }

      const updates = {}
      if (body.planMode !== undefined) updates.planMode = body.planMode
      if (body.targetBudgetMinor !== undefined) updates.targetBudgetMinor = body.targetBudgetMinor
      if (body.ownVehicle !== undefined) updates.ownVehicle = body.ownVehicle
      if (body.alreadyHaveStay !== undefined) updates.alreadyHaveStay = body.alreadyHaveStay
      if (body.preferences !== undefined) updates.preferences = body.preferences

      const updatedTrip = await Trip.findOneAndUpdate(
        { _id: trip._id, owner: req.user._id, version: trip.version },
        { $set: updates, $inc: { version: 1 } },
        { returnDocument: 'after' }
      )

      if (!updatedTrip) {
        return res.status(409).json({
          success: false,
          code: 'VERSION_CONFLICT',
          message: 'Trip was updated concurrently. Please refresh and try again.',
        })
      }

      const days = await ItineraryDay.find({ trip: updatedTrip._id }).sort({ dayIndex: 1 }).lean()
      const data = formatTrip(updatedTrip, days)
      return res.status(200).json({
        success: true,
        message: 'Preferences updated successfully.',
        data,
        trip: data,
      })
    } catch (err) {
      return next(err)
    }
  }
)

router.delete('/:id', requireDatabase, requireAuth, async (req, res, next) => {
  try {
    const trip = await findOwnedTrip(req.params.id, req.user._id)
    if (!trip) {
      return res.status(404).json({ success: false, message: 'Trip not found.' })
    }

    await Promise.all([
      TripBudgetItem.deleteMany({ trip: trip._id }),
      ItineraryItem.deleteMany({ trip: trip._id }),
      ItineraryDay.deleteMany({ trip: trip._id }),
      Trip.deleteOne({ _id: trip._id, owner: req.user._id }),
    ])

    return res.status(200).json({
      success: true,
      message: 'Trip deleted successfully.',
    })
  } catch (err) {
    return next(err)
  }
})

router.post(
  '/:tripId/days/:dayId/items',
  requireDatabase,
  requireAuth,
  validateBody(createItineraryItemSchema),
  async (req, res, next) => {
    try {
      const { trip, day } = await findOwnedTripDay(req.params.tripId, req.params.dayId, req.user._id)
      if (!trip || !day) {
        return res.status(404).json({ success: false, message: 'Itinerary day not found in trip.' })
      }

      const body = req.validatedBody
      let place = null
      if (body.placeId !== undefined && body.placeId !== null && body.placeId !== '') {
        if (!mongoose.Types.ObjectId.isValid(body.placeId)) {
          return res.status(400).json({ success: false, message: 'Invalid place ID.' })
        }
        place = await Place.findOne({ _id: body.placeId, active: true }).lean()
        if (!place) {
          return res.status(404).json({ success: false, message: 'Place not found.' })
        }
      }

      const existingItems = await ItineraryItem.find({ itineraryDay: day._id })
        .sort({ itemOrder: 1, _id: 1 })
        .select('_id itemOrder')
        .lean()

      const category =
        body.category ||
        (place && ITINERARY_ITEM_CATEGORIES.includes(place.category) ? place.category : 'ACTIVITY')
      const title = (body.title || '').trim() || (place ? place.name : 'Planned Stop')

      const targetOrder =
        body.itemOrder !== undefined
          ? Math.max(1, Math.min(existingItems.length + 1, body.itemOrder))
          : existingItems.length + 1

      if (targetOrder <= existingItems.length) {
        const bulkShift = existingItems
          .filter((it) => it.itemOrder >= targetOrder)
          .map((it, idx) => ({
            updateOne: {
              filter: { _id: it._id },
              update: { $set: { itemOrder: targetOrder + idx + 1 } },
            },
          }))
        if (bulkShift.length > 0) {
          await ItineraryItem.bulkWrite(bulkShift)
        }
      }

      const item = await ItineraryItem.create({
        trip: trip._id,
        itineraryDay: day._id,
        place: place ? place._id : null,
        itemOrder: targetOrder,
        category,
        title,
        plannedStart: body.plannedStart || '',
        plannedEnd: body.plannedEnd || '',
        notes: body.notes || '',
        estimateMinor: body.estimateMinor ?? (place ? place.estimatedCostMinor ?? 0 : 0),
        currency: body.currency || (place ? place.currency : 'INR') || 'INR',
      })

      const data = formatItem(item)
      return res.status(201).json({
        success: true,
        message: 'Itinerary item added successfully.',
        data,
        item: data,
      })
    } catch (err) {
      return next(err)
    }
  }
)

router.get('/:tripId/days/:dayId/items', requireDatabase, requireAuth, async (req, res, next) => {
  try {
    const { trip, day } = await findOwnedTripDay(req.params.tripId, req.params.dayId, req.user._id)
    if (!trip || !day) {
      return res.status(404).json({ success: false, message: 'Itinerary day not found in trip.' })
    }

    const items = await ItineraryItem.find({ itineraryDay: day._id, trip: trip._id })
      .sort({ itemOrder: 1, _id: 1 })
      .lean()
    const data = items.map(formatItem)
    return res.status(200).json({
      success: true,
      message: 'Itinerary items retrieved successfully.',
      data,
      items: data,
    })
  } catch (err) {
    return next(err)
  }
})

router.patch(
  '/:tripId/days/:dayId/items/:itemId',
  requireDatabase,
  requireAuth,
  validateBody(updateItineraryItemSchema),
  async (req, res, next) => {
    try {
      const { trip, day } = await findOwnedTripDay(req.params.tripId, req.params.dayId, req.user._id)
      if (!trip || !day || !mongoose.Types.ObjectId.isValid(req.params.itemId)) {
        return res.status(404).json({ success: false, message: 'Itinerary item not found.' })
      }

      const item = await ItineraryItem.findOne({
        _id: req.params.itemId,
        itineraryDay: day._id,
        trip: trip._id,
      })
      if (!item) {
        return res.status(404).json({ success: false, message: 'Itinerary item not found.' })
      }

      const body = req.validatedBody
      if (body.category !== undefined) item.category = body.category
      if (body.title !== undefined) item.title = body.title
      if (body.plannedStart !== undefined) item.plannedStart = body.plannedStart
      if (body.plannedEnd !== undefined) item.plannedEnd = body.plannedEnd
      if (body.notes !== undefined) item.notes = body.notes
      if (body.estimateMinor !== undefined) item.estimateMinor = body.estimateMinor
      if (body.currency !== undefined) item.currency = body.currency
      await item.save()

      if (body.itemOrder !== undefined) {
        const siblings = await ItineraryItem.find({ itineraryDay: day._id, trip: trip._id })
          .sort({ itemOrder: 1, _id: 1 })
          .select('_id itemOrder')
          .lean()
        const withoutCurrent = siblings.filter((s) => s._id.toString() !== item._id.toString())
        const insertIdx = Math.max(0, Math.min(withoutCurrent.length, body.itemOrder - 1))
        withoutCurrent.splice(insertIdx, 0, { _id: item._id })

        const ops = withoutCurrent.map((entry, idx) => ({
          updateOne: {
            filter: { _id: entry._id },
            update: { $set: { itemOrder: idx + 1 } },
          },
        }))
        if (ops.length > 0) {
          await ItineraryItem.bulkWrite(ops)
        }
        item.itemOrder = insertIdx + 1
      }

      const data = formatItem(item)
      return res.status(200).json({
        success: true,
        message: 'Itinerary item updated successfully.',
        data,
        item: data,
      })
    } catch (err) {
      return next(err)
    }
  }
)

router.delete('/:tripId/days/:dayId/items/:itemId', requireDatabase, requireAuth, async (req, res, next) => {
  try {
    const { trip, day } = await findOwnedTripDay(req.params.tripId, req.params.dayId, req.user._id)
    if (!trip || !day || !mongoose.Types.ObjectId.isValid(req.params.itemId)) {
      return res.status(404).json({ success: false, message: 'Itinerary item not found.' })
    }

    const deleted = await ItineraryItem.findOneAndDelete({
      _id: req.params.itemId,
      itineraryDay: day._id,
      trip: trip._id,
    })
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Itinerary item not found.' })
    }

    const remaining = await ItineraryItem.find({ itineraryDay: day._id, trip: trip._id })
      .sort({ itemOrder: 1, _id: 1 })
      .select('_id')
      .lean()
    if (remaining.length > 0) {
      await ItineraryItem.bulkWrite(
        remaining.map((r, idx) => ({
          updateOne: { filter: { _id: r._id }, update: { $set: { itemOrder: idx + 1 } } },
        }))
      )
    }

    return res.status(200).json({
      success: true,
      message: 'Itinerary item deleted successfully.',
    })
  } catch (err) {
    return next(err)
  }
})

async function buildBudgetResponse(trip) {
  const [budgetItems, itineraryItems] = await Promise.all([
    TripBudgetItem.find({ trip: trip._id, owner: trip.owner }).sort({ createdAt: 1, _id: 1 }).lean(),
    ItineraryItem.find({ trip: trip._id }).select('estimateMinor').lean(),
  ])
  return computeTripBudgetSummary(trip, budgetItems, itineraryItems)
}

router.get('/:id/budget', requireDatabase, requireAuth, async (req, res, next) => {
  try {
    const trip = await findOwnedTrip(req.params.id, req.user._id)
    if (!trip) {
      return res.status(404).json({ success: false, message: 'Trip not found.' })
    }
    const summary = await buildBudgetResponse(trip)
    return res.status(200).json({
      success: true,
      data: summary,
      budget: summary,
    })
  } catch (err) {
    return next(err)
  }
})

router.post(
  '/:id/budget',
  requireDatabase,
  requireAuth,
  validateBody(createBudgetItemSchema),
  async (req, res, next) => {
    try {
      const trip = await findOwnedTrip(req.params.id, req.user._id)
      if (!trip) {
        return res.status(404).json({ success: false, message: 'Trip not found.' })
      }
      const created = await TripBudgetItem.create({
        ...req.validatedBody,
        trip: trip._id,
        owner: req.user._id,
        sourceType: 'MANUAL',
      })
      const summary = await buildBudgetResponse(trip)
      return res.status(201).json({
        success: true,
        message: 'Budget item added successfully.',
        createdItemId: created._id.toString(),
        data: summary,
        budget: summary,
      })
    } catch (err) {
      return next(err)
    }
  }
)

async function updateBudgetItemHandler(req, res, next) {
  try {
    const trip = await findOwnedTrip(req.params.id, req.user._id)
    if (!trip || !mongoose.Types.ObjectId.isValid(req.params.budgetItemId)) {
      return res.status(404).json({ success: false, message: 'Budget item not found.' })
    }
    const item = await TripBudgetItem.findOne({
      _id: req.params.budgetItemId,
      trip: trip._id,
      owner: req.user._id,
    })
    if (!item) {
      return res.status(404).json({ success: false, message: 'Budget item not found.' })
    }
    Object.assign(item, req.validatedBody)
    await item.save()
    const summary = await buildBudgetResponse(trip)
    return res.status(200).json({
      success: true,
      message: 'Budget item updated successfully.',
      data: summary,
      budget: summary,
    })
  } catch (err) {
    return next(err)
  }
}

router.patch(
  '/:id/budget/:budgetItemId',
  requireDatabase,
  requireAuth,
  validateBody(updateBudgetItemSchema),
  updateBudgetItemHandler
)
router.put(
  '/:id/budget/:budgetItemId',
  requireDatabase,
  requireAuth,
  validateBody(updateBudgetItemSchema),
  updateBudgetItemHandler
)

router.delete('/:id/budget/:budgetItemId', requireDatabase, requireAuth, async (req, res, next) => {
  try {
    const trip = await findOwnedTrip(req.params.id, req.user._id)
    if (!trip || !mongoose.Types.ObjectId.isValid(req.params.budgetItemId)) {
      return res.status(404).json({ success: false, message: 'Budget item not found.' })
    }
    const deleted = await TripBudgetItem.findOneAndDelete({
      _id: req.params.budgetItemId,
      trip: trip._id,
      owner: req.user._id,
    })
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Budget item not found.' })
    }
    const summary = await buildBudgetResponse(trip)
    return res.status(200).json({
      success: true,
      message: 'Budget item deleted successfully.',
      data: summary,
      budget: summary,
    })
  } catch (err) {
    return next(err)
  }
})

router.buildDayScaffolding = buildDayScaffolding
router.parseDateUtc = parseDateUtc
router.validateDateRange = validateDateRange
router.formatTrip = formatTrip

module.exports = router
