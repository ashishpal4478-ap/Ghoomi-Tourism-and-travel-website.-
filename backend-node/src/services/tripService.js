const mongoose = require('mongoose')

const { Trip } = require('../models/Trip')
const ItineraryDay = require('../models/ItineraryDay')
const { ItineraryItem } = require('../models/ItineraryItem')
const { TripBudgetItem } = require('../models/TripBudgetItem')
const Destination = require('../models/Destination')
const { computeTripBudgetSummary } = require('../utils/budgetCalc')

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

async function buildBudgetResponse(trip) {
  const [budgetItems, itineraryItems] = await Promise.all([
    TripBudgetItem.find({ trip: trip._id, owner: trip.owner }).sort({ createdAt: 1, _id: 1 }).lean(),
    ItineraryItem.find({ trip: trip._id }).select('estimateMinor').lean(),
  ])
  return computeTripBudgetSummary(trip, budgetItems, itineraryItems)
}

module.exports = {
  MS_PER_DAY,
  MAX_TRIP_DAYS,
  parseDateUtc,
  validateDateRange,
  formatDay,
  formatTrip,
  formatItem,
  buildDayScaffolding,
  findOwnedTrip,
  findOwnedTripDay,
  resolveOptionalDestinationId,
  buildBudgetResponse,
}
