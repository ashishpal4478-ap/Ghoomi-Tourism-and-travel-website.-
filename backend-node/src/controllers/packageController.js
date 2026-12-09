const Package = require('../models/Package')
const { parseBoundedLimit } = require('../utils/queryHelpers')
const { sendSuccess, sendError } = require('../utils/apiResponse')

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

async function listPackages(req, res, next) {
  try {
    const filter = { isActive: true }
    if (typeof req.query.category === 'string' && req.query.category.trim()) {
      filter.category = req.query.category.trim()
    }
    const limit = parseBoundedLimit(req.query.limit, { defaultLimit: 50, maxLimit: 100 })
    const rows = await Package.find(filter).sort({ createdAt: -1 }).limit(limit).lean()
    const packages = rows.map(serializePackage)
    res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300')
    return sendSuccess(res, 200, { packages })
  } catch (err) {
    return next(err)
  }
}

async function getPackageBySlug(req, res, next) {
  try {
    const slug = String(req.params.slug || '').trim().toLowerCase()
    if (!slug) {
      return sendError(res, 400, 'Package slug is required.')
    }
    const doc = await Package.findOne({ slug, isActive: true }).lean()
    if (!doc) {
      return sendError(res, 404, 'Package not found.')
    }
    const serialized = serializePackage(doc)
    res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300')
    return sendSuccess(res, 200, {
      data: serialized,
      package: serialized,
    })
  } catch (err) {
    return next(err)
  }
}

module.exports = {
  listPackages,
  getPackageBySlug,
}
