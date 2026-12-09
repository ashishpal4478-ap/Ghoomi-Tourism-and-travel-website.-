const express = require('express')
const Package = require('../models/Package')
const { requireDatabase } = require('../middleware/dbReady')

const router = express.Router()

function serializePackage(doc) {
  const inr = Number.isFinite(doc.estimatedPriceInr) ? doc.estimatedPriceInr : 0
  const minor =
    Number.isInteger(doc.estimatedPriceMinor) && doc.estimatedPriceMinor >= 0
      ? doc.estimatedPriceMinor
      : Math.round(inr * 100)
  return {
    ...doc,
    id: doc._id.toString(),
    estimatedPriceInr: inr,
    estimatedPriceMinor: minor,
  }
}

router.get('/', requireDatabase, async (req, res, next) => {
  try {
    const filter = { isActive: true }
    if (typeof req.query.category === 'string' && req.query.category.trim()) {
      filter.category = req.query.category.trim()
    }
    const rows = await Package.find(filter).sort({ createdAt: -1 }).lean()
    const packages = rows.map(serializePackage)
    return res.status(200).json({
      success: true,
      packages,
    })
  } catch (err) {
    return next(err)
  }
})

router.get('/:slug', requireDatabase, async (req, res, next) => {
  try {
    const slug = String(req.params.slug || '').trim().toLowerCase()
    if (!slug) {
      return res.status(400).json({ success: false, message: 'Package slug is required.' })
    }
    const doc = await Package.findOne({ slug, isActive: true }).lean()
    if (!doc) {
      return res.status(404).json({ success: false, message: 'Package not found.' })
    }
    const serialized = serializePackage(doc)
    return res.status(200).json({
      success: true,
      data: serialized,
      package: serialized,
    })
  } catch (err) {
    return next(err)
  }
})

module.exports = router
