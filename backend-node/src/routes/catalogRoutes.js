const express = require('express')
const mongoose = require('mongoose')

const Destination = require('../models/Destination')
const { Place, PLACE_CATEGORIES } = require('../models/Place')
const { requireDatabase } = require('../middleware/dbReady')

const router = express.Router()

function escapeRegex(raw) {
  return String(raw).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function parsePagination(query) {
  const rawPage = Number(query.page)
  const rawLimit = Number(query.limit)
  const page = Number.isInteger(rawPage) && rawPage >= 1 ? rawPage : 1
  const limit = Number.isInteger(rawLimit) && rawLimit >= 1 && rawLimit <= 50 ? rawLimit : 20
  const skip = (page - 1) * limit
  return { page, limit, skip }
}

function formatDestinationDoc(doc) {
  return {
    id: doc._id.toString(),
    slug: doc.slug,
    name: doc.name,
    stateRegion: doc.stateRegion || '',
    countryCode: doc.countryCode || 'IN',
    latitude: doc.latitude ?? null,
    longitude: doc.longitude ?? null,
    summary: doc.summary || '',
    contentSource: doc.contentSource || '',
    imageLicenseRef: doc.imageLicenseRef || '',
    active: Boolean(doc.active),
    updatedAt: doc.updatedAt,
  }
}

function formatPlaceDoc(doc) {
  return {
    id: doc._id.toString(),
    destinationId: doc.destination ? doc.destination.toString() : null,
    name: doc.name,
    category: doc.category,
    addressLabel: doc.addressLabel || '',
    latitude: doc.latitude ?? null,
    longitude: doc.longitude ?? null,
    description: doc.description || '',
    sourceName: doc.sourceName || '',
    sourceUrl: doc.sourceUrl || '',
    infoVerifiedAt: doc.infoVerifiedAt || null,
    openingHours: doc.openingHours || null,
    estimatedCostMinor: doc.estimatedCostMinor ?? 0,
    currency: doc.currency || 'INR',
    active: Boolean(doc.active),
    updatedAt: doc.updatedAt,
  }
}

async function queryPlaces({ destinationId, category, queryText, sortKey, page, limit, skip }) {
  const filter = { active: true }

  if (destinationId !== undefined && destinationId !== null && String(destinationId).trim() !== '') {
    const trimmed = String(destinationId).trim()
    if (!mongoose.Types.ObjectId.isValid(trimmed)) {
      return { ok: false, status: 400, message: 'Invalid destination ID.' }
    }
    filter.destination = new mongoose.Types.ObjectId(trimmed)
  }

  if (category !== undefined && category !== null && String(category).trim() !== '') {
    const normalizedCategory = String(category).trim().toUpperCase()
    if (!PLACE_CATEGORIES.includes(normalizedCategory)) {
      return {
        ok: false,
        status: 400,
        message: `Invalid category. Must be one of: ${PLACE_CATEGORIES.join(', ')}.`,
      }
    }
    filter.category = normalizedCategory
  }

  if (typeof queryText === 'string' && queryText.trim()) {
    const safeRegex = new RegExp(escapeRegex(queryText.trim()), 'i')
    filter.$or = [{ name: safeRegex }, { description: safeRegex }, { addressLabel: safeRegex }]
  }

  const sortMap = {
    name: { name: 1, _id: 1 },
    cost_asc: { estimatedCostMinor: 1, name: 1 },
    cost_desc: { estimatedCostMinor: -1, name: 1 },
  }
  const sort = sortMap[sortKey] || sortMap.name

  const [rows, total] = await Promise.all([
    Place.find(filter).sort(sort).skip(skip).limit(limit).lean(),
    Place.countDocuments(filter),
  ])

  return {
    ok: true,
    places: rows.map(formatPlaceDoc),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  }
}

router.get('/destinations', requireDatabase, async (req, res, next) => {
  try {
    const filter = { active: true }
    if (typeof req.query.query === 'string' && req.query.query.trim()) {
      const safeRegex = new RegExp(escapeRegex(req.query.query.trim()), 'i')
      filter.$or = [{ name: safeRegex }, { stateRegion: safeRegex }, { summary: safeRegex }]
    }
    if (typeof req.query.stateRegion === 'string' && req.query.stateRegion.trim()) {
      filter.stateRegion = new RegExp(escapeRegex(req.query.stateRegion.trim()), 'i')
    }

    const { page, limit, skip } = parsePagination(req.query)
    const sort = req.query.sort === 'recent' ? { updatedAt: -1, name: 1 } : { name: 1, _id: 1 }

    const [rows, total] = await Promise.all([
      Destination.find(filter).sort(sort).skip(skip).limit(limit).lean(),
      Destination.countDocuments(filter),
    ])

    const destinations = rows.map(formatDestinationDoc)
    return res.status(200).json({
      success: true,
      message: 'Destinations retrieved successfully.',
      data: destinations,
      destinations,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    })
  } catch (err) {
    return next(err)
  }
})

router.get('/destinations/:slug', requireDatabase, async (req, res, next) => {
  try {
    const slug = String(req.params.slug || '').trim().toLowerCase()
    if (!slug) {
      return res.status(400).json({ success: false, message: 'Destination slug is required.' })
    }

    const doc = await Destination.findOne({ slug, active: true }).lean()
    if (!doc) {
      return res.status(404).json({ success: false, message: 'Destination not found.' })
    }

    const formatted = formatDestinationDoc(doc)
    return res.status(200).json({
      success: true,
      message: 'Destination retrieved successfully.',
      data: formatted,
      destination: formatted,
    })
  } catch (err) {
    return next(err)
  }
})

router.get('/destinations/:id/places', requireDatabase, async (req, res, next) => {
  try {
    const destId = String(req.params.id || '').trim()
    if (!mongoose.Types.ObjectId.isValid(destId)) {
      return res.status(400).json({ success: false, message: 'Invalid destination ID.' })
    }

    const destExists = await Destination.findOne({ _id: destId, active: true }).select('_id').lean()
    if (!destExists) {
      return res.status(404).json({ success: false, message: 'Destination not found.' })
    }

    const { page, limit, skip } = parsePagination(req.query)
    const result = await queryPlaces({
      destinationId: destId,
      category: req.query.category,
      queryText: req.query.query,
      sortKey: req.query.sort,
      page,
      limit,
      skip,
    })

    if (!result.ok) {
      return res.status(result.status).json({ success: false, message: result.message })
    }

    return res.status(200).json({
      success: true,
      message: 'Places retrieved successfully.',
      data: result.places,
      places: result.places,
      pagination: result.pagination,
    })
  } catch (err) {
    return next(err)
  }
})

router.get('/places', requireDatabase, async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query)
    const result = await queryPlaces({
      destinationId: req.query.destinationId,
      category: req.query.category,
      queryText: req.query.query,
      sortKey: req.query.sort,
      page,
      limit,
      skip,
    })

    if (!result.ok) {
      return res.status(result.status).json({ success: false, message: result.message })
    }

    return res.status(200).json({
      success: true,
      message: 'Places retrieved successfully.',
      data: result.places,
      places: result.places,
      pagination: result.pagination,
    })
  } catch (err) {
    return next(err)
  }
})

router.get('/places/:id', requireDatabase, async (req, res, next) => {
  try {
    const placeId = String(req.params.id || '').trim()
    if (!mongoose.Types.ObjectId.isValid(placeId)) {
      return res.status(400).json({ success: false, message: 'Invalid place ID.' })
    }

    const doc = await Place.findOne({ _id: placeId, active: true }).lean()
    if (!doc) {
      return res.status(404).json({ success: false, message: 'Place not found.' })
    }

    const formatted = formatPlaceDoc(doc)
    return res.status(200).json({
      success: true,
      message: 'Place retrieved successfully.',
      data: formatted,
      place: formatted,
    })
  } catch (err) {
    return next(err)
  }
})

module.exports = router
