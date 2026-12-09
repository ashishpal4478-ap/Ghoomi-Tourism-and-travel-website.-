const mongoose = require('mongoose')

const { Trip, TRIP_STATUSES } = require('../models/Trip')
const ItineraryDay = require('../models/ItineraryDay')
const { ItineraryItem, ITINERARY_ITEM_CATEGORIES } = require('../models/ItineraryItem')
const { TripBudgetItem } = require('../models/TripBudgetItem')
const { Place } = require('../models/Place')
const {
  parseDateUtc,
  validateDateRange,
  formatTrip,
  formatItem,
  buildDayScaffolding,
  findOwnedTrip,
  findOwnedTripDay,
  resolveOptionalDestinationId,
  buildBudgetResponse,
} = require('../services/tripService')
const { parseBoundedLimit } = require('../utils/queryHelpers')
const { sendSuccess, sendError, isValidObjectId } = require('../utils/apiResponse')

async function createTrip(req, res, next) {
  try {
    const body = req.validatedBody
    const startDate = parseDateUtc(body.startDate)
    const endDate = parseDateUtc(body.endDate)
    const dateCheck = validateDateRange(startDate, endDate)
    if (!dateCheck.ok) {
      return sendError(res, 400, dateCheck.message)
    }

    const destCheck = await resolveOptionalDestinationId(body.destinationId)
    if (!destCheck.ok) {
      return sendError(res, destCheck.status, destCheck.message)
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

    return sendSuccess(res, 201, {
      message: 'Trip created successfully.',
      data,
      trip: data,
    })
  } catch (err) {
    return next(err)
  }
}

async function listTrips(req, res, next) {
  try {
    const filter = { owner: req.user._id }
    if (typeof req.query.status === 'string' && req.query.status.trim()) {
      const normalizedStatus = req.query.status.trim().toUpperCase()
      if (!TRIP_STATUSES.includes(normalizedStatus)) {
        return sendError(res, 400, 'Invalid trip status filter.')
      }
      filter.status = normalizedStatus
    }

    const limit = parseBoundedLimit(req.query.limit, { defaultLimit: 50, maxLimit: 100 })
    const trips = await Trip.find(filter).sort({ updatedAt: -1 }).limit(limit).lean()
    const data = trips.map((t) => formatTrip(t, null))
    return sendSuccess(res, 200, {
      data,
      trips: data,
    })
  } catch (err) {
    return next(err)
  }
}

async function getTripById(req, res, next) {
  try {
    const trip = await findOwnedTrip(req.params.id, req.user._id)
    if (!trip) {
      return sendError(res, 404, 'Trip not found.')
    }

    const days = await ItineraryDay.find({ trip: trip._id }).sort({ dayIndex: 1 }).lean()
    const data = formatTrip(trip, days)
    return sendSuccess(res, 200, {
      data,
      trip: data,
    })
  } catch (err) {
    return next(err)
  }
}

async function updateTrip(req, res, next) {
  try {
    const body = req.validatedBody
    const trip = await findOwnedTrip(req.params.id, req.user._id)
    if (!trip) {
      return sendError(res, 404, 'Trip not found.')
    }

    if (body.version !== undefined && body.version !== trip.version) {
      return sendError(
        res,
        409,
        `Trip version conflict. Expected version ${trip.version}, received ${body.version}.`,
        { code: 'VERSION_CONFLICT' }
      )
    }

    const newStart = body.startDate !== undefined ? parseDateUtc(body.startDate) : trip.startDate
    const newEnd = body.endDate !== undefined ? parseDateUtc(body.endDate) : trip.endDate
    if (body.startDate !== undefined || body.endDate !== undefined) {
      const dateCheck = validateDateRange(newStart, newEnd)
      if (!dateCheck.ok) {
        return sendError(res, 400, dateCheck.message)
      }
    }

    const updates = {}
    for (const key of [
      'title',
      'originLabel',
      'destinationLabel',
      'timezone',
      'travelerCount',
      'planMode',
      'status',
      'targetBudgetMinor',
      'currency',
      'ownVehicle',
      'alreadyHaveStay',
      'preferences',
    ]) {
      if (body[key] !== undefined) updates[key] = body[key]
    }

    if (body.destinationId !== undefined) {
      const destCheck = await resolveOptionalDestinationId(body.destinationId)
      if (!destCheck.ok) {
        return sendError(res, destCheck.status, destCheck.message)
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
      return sendError(res, 409, 'Trip was updated concurrently. Please refresh and try again.', {
        code: 'VERSION_CONFLICT',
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
    return sendSuccess(res, 200, {
      message: 'Trip updated successfully.',
      data,
      trip: data,
    })
  } catch (err) {
    return next(err)
  }
}

async function getTripPreferences(req, res, next) {
  try {
    const trip = await findOwnedTrip(req.params.id, req.user._id)
    if (!trip) {
      return sendError(res, 404, 'Trip not found.')
    }
    const days = await ItineraryDay.find({ trip: trip._id }).sort({ dayIndex: 1 }).lean()
    const data = formatTrip(trip, days)
    return sendSuccess(res, 200, {
      data,
      trip: data,
    })
  } catch (err) {
    return next(err)
  }
}

async function updateTripPreferences(req, res, next) {
  try {
    const body = req.validatedBody
    const trip = await findOwnedTrip(req.params.id, req.user._id)
    if (!trip) {
      return sendError(res, 404, 'Trip not found.')
    }

    if (body.version !== undefined && body.version !== trip.version) {
      return sendError(
        res,
        409,
        `Trip version conflict. Expected version ${trip.version}, received ${body.version}.`,
        { code: 'VERSION_CONFLICT' }
      )
    }

    const updates = {}
    for (const key of ['planMode', 'targetBudgetMinor', 'ownVehicle', 'alreadyHaveStay', 'preferences']) {
      if (body[key] !== undefined) updates[key] = body[key]
    }

    const updatedTrip = await Trip.findOneAndUpdate(
      { _id: trip._id, owner: req.user._id, version: trip.version },
      { $set: updates, $inc: { version: 1 } },
      { returnDocument: 'after' }
    )

    if (!updatedTrip) {
      return sendError(res, 409, 'Trip was updated concurrently. Please refresh and try again.', {
        code: 'VERSION_CONFLICT',
      })
    }

    const days = await ItineraryDay.find({ trip: updatedTrip._id }).sort({ dayIndex: 1 }).lean()
    const data = formatTrip(updatedTrip, days)
    return sendSuccess(res, 200, {
      message: 'Preferences updated successfully.',
      data,
      trip: data,
    })
  } catch (err) {
    return next(err)
  }
}

async function deleteTrip(req, res, next) {
  try {
    const trip = await findOwnedTrip(req.params.id, req.user._id)
    if (!trip) {
      return sendError(res, 404, 'Trip not found.')
    }

    await Promise.all([
      TripBudgetItem.deleteMany({ trip: trip._id }),
      ItineraryItem.deleteMany({ trip: trip._id }),
      ItineraryDay.deleteMany({ trip: trip._id }),
      Trip.deleteOne({ _id: trip._id, owner: req.user._id }),
    ])

    return sendSuccess(res, 200, { message: 'Trip deleted successfully.' })
  } catch (err) {
    return next(err)
  }
}

async function addItineraryItem(req, res, next) {
  try {
    const { trip, day } = await findOwnedTripDay(req.params.tripId, req.params.dayId, req.user._id)
    if (!trip || !day) {
      return sendError(res, 404, 'Itinerary day not found in trip.')
    }

    const body = req.validatedBody
    let place = null
    if (body.placeId !== undefined && body.placeId !== null && body.placeId !== '') {
      if (!isValidObjectId(body.placeId)) {
        return sendError(res, 400, 'Invalid place ID.')
      }
      place = await Place.findOne({ _id: body.placeId, active: true }).lean()
      if (!place) {
        return sendError(res, 404, 'Place not found.')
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
    return sendSuccess(res, 201, {
      message: 'Itinerary item added successfully.',
      data,
      item: data,
    })
  } catch (err) {
    return next(err)
  }
}

async function listItineraryItems(req, res, next) {
  try {
    const { trip, day } = await findOwnedTripDay(req.params.tripId, req.params.dayId, req.user._id)
    if (!trip || !day) {
      return sendError(res, 404, 'Itinerary day not found in trip.')
    }

    const items = await ItineraryItem.find({ itineraryDay: day._id, trip: trip._id })
      .sort({ itemOrder: 1, _id: 1 })
      .lean()
    const data = items.map(formatItem)
    return sendSuccess(res, 200, {
      message: 'Itinerary items retrieved successfully.',
      data,
      items: data,
    })
  } catch (err) {
    return next(err)
  }
}

async function updateItineraryItem(req, res, next) {
  try {
    const { trip, day } = await findOwnedTripDay(req.params.tripId, req.params.dayId, req.user._id)
    if (!trip || !day || !isValidObjectId(req.params.itemId)) {
      return sendError(res, 404, 'Itinerary item not found.')
    }

    const item = await ItineraryItem.findOne({
      _id: req.params.itemId,
      itineraryDay: day._id,
      trip: trip._id,
    })
    if (!item) {
      return sendError(res, 404, 'Itinerary item not found.')
    }

    const body = req.validatedBody
    for (const key of ['category', 'title', 'plannedStart', 'plannedEnd', 'notes', 'estimateMinor', 'currency']) {
      if (body[key] !== undefined) item[key] = body[key]
    }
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
    return sendSuccess(res, 200, {
      message: 'Itinerary item updated successfully.',
      data,
      item: data,
    })
  } catch (err) {
    return next(err)
  }
}

async function deleteItineraryItem(req, res, next) {
  try {
    const { trip, day } = await findOwnedTripDay(req.params.tripId, req.params.dayId, req.user._id)
    if (!trip || !day || !isValidObjectId(req.params.itemId)) {
      return sendError(res, 404, 'Itinerary item not found.')
    }

    const deleted = await ItineraryItem.findOneAndDelete({
      _id: req.params.itemId,
      itineraryDay: day._id,
      trip: trip._id,
    })
    if (!deleted) {
      return sendError(res, 404, 'Itinerary item not found.')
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

    return sendSuccess(res, 200, { message: 'Itinerary item deleted successfully.' })
  } catch (err) {
    return next(err)
  }
}

async function getTripBudget(req, res, next) {
  try {
    const trip = await findOwnedTrip(req.params.id, req.user._id)
    if (!trip) {
      return sendError(res, 404, 'Trip not found.')
    }
    const summary = await buildBudgetResponse(trip)
    return sendSuccess(res, 200, {
      data: summary,
      budget: summary,
    })
  } catch (err) {
    return next(err)
  }
}

async function createTripBudgetItem(req, res, next) {
  try {
    const trip = await findOwnedTrip(req.params.id, req.user._id)
    if (!trip) {
      return sendError(res, 404, 'Trip not found.')
    }
    const created = await TripBudgetItem.create({
      ...req.validatedBody,
      trip: trip._id,
      owner: req.user._id,
      sourceType: 'MANUAL',
    })
    const summary = await buildBudgetResponse(trip)
    return sendSuccess(res, 201, {
      message: 'Budget item added successfully.',
      createdItemId: created._id.toString(),
      data: summary,
      budget: summary,
    })
  } catch (err) {
    return next(err)
  }
}

async function updateTripBudgetItem(req, res, next) {
  try {
    const trip = await findOwnedTrip(req.params.id, req.user._id)
    if (!trip || !mongoose.Types.ObjectId.isValid(req.params.budgetItemId)) {
      return sendError(res, 404, 'Budget item not found.')
    }
    const item = await TripBudgetItem.findOne({
      _id: req.params.budgetItemId,
      trip: trip._id,
      owner: req.user._id,
    })
    if (!item) {
      return sendError(res, 404, 'Budget item not found.')
    }
    Object.assign(item, req.validatedBody)
    await item.save()
    const summary = await buildBudgetResponse(trip)
    return sendSuccess(res, 200, {
      message: 'Budget item updated successfully.',
      data: summary,
      budget: summary,
    })
  } catch (err) {
    return next(err)
  }
}

async function deleteTripBudgetItem(req, res, next) {
  try {
    const trip = await findOwnedTrip(req.params.id, req.user._id)
    if (!trip || !isValidObjectId(req.params.budgetItemId)) {
      return sendError(res, 404, 'Budget item not found.')
    }
    const deleted = await TripBudgetItem.findOneAndDelete({
      _id: req.params.budgetItemId,
      trip: trip._id,
      owner: req.user._id,
    })
    if (!deleted) {
      return sendError(res, 404, 'Budget item not found.')
    }
    const summary = await buildBudgetResponse(trip)
    return sendSuccess(res, 200, {
      message: 'Budget item deleted successfully.',
      data: summary,
      budget: summary,
    })
  } catch (err) {
    return next(err)
  }
}

module.exports = {
  createTrip,
  listTrips,
  getTripById,
  updateTrip,
  getTripPreferences,
  updateTripPreferences,
  deleteTrip,
  addItineraryItem,
  listItineraryItems,
  updateItineraryItem,
  deleteItineraryItem,
  getTripBudget,
  createTripBudgetItem,
  updateTripBudgetItem,
  deleteTripBudgetItem,
}
