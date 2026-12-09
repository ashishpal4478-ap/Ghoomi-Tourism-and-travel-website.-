const mongoose = require('mongoose')
const Package = require('../models/Package')

/**
 * Resolves an optional packageId string into a verified active Package ObjectId.
 * Returns { ok: true, packageId } or { ok: false, status, message }.
 */
async function resolveOptionalPackageId(rawPackageId) {
  if (rawPackageId === undefined || rawPackageId === null || rawPackageId === '') {
    return { ok: true, packageId: null, packageDoc: null }
  }

  const normalized = String(rawPackageId).trim()
  if (!normalized) {
    return { ok: true, packageId: null, packageDoc: null }
  }

  if (!mongoose.Types.ObjectId.isValid(normalized)) {
    return { ok: false, status: 400, message: 'Invalid package ID.' }
  }

  const pkg = await Package.findOne({ _id: normalized, isActive: true })
    .select('_id estimatedPriceInr estimatedPriceMinor')
    .lean()
  if (!pkg) {
    return { ok: false, status: 404, message: 'Package not found.' }
  }

  return { ok: true, packageId: pkg._id, packageDoc: pkg }
}

module.exports = { resolveOptionalPackageId }
