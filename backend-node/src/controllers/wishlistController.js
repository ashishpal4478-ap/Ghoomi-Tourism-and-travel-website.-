const mongoose = require('mongoose')
const { WishlistItem, WISHLIST_ITEM_TYPES } = require('../models/WishlistItem')
const Package = require('../models/Package')
const Destination = require('../models/Destination')
const { Place } = require('../models/Place')
const { wishlistItemTypeSchema, isCanonicalObjectId } = require('../validators/wishlistValidators')
const { parseBoundedLimit } = require('../utils/queryHelpers')
const { sendSuccess, sendError } = require('../utils/apiResponse')

function serializePackageTarget(pkg) {
  return {
    id: pkg._id.toString(),
    slug: pkg.slug,
    title: pkg.title,
    category: pkg.category,
    destination: pkg.destination,
    durationDays: pkg.durationDays,
    estimatedPriceInr: pkg.estimatedPriceInr,
    estimatedPriceMinor: pkg.estimatedPriceMinor ?? Math.round((pkg.estimatedPriceInr || 0) * 100),
    availabilityMode: pkg.availabilityMode || 'PLANNING_ONLY',
  }
}

function serializeDestinationTarget(dest) {
  return {
    id: dest._id.toString(),
    slug: dest.slug,
    name: dest.name,
    stateRegion: dest.stateRegion || '',
    countryCode: dest.countryCode || 'IN',
    summary: dest.summary || '',
  }
}

function serializePlaceTarget(place) {
  return {
    id: place._id.toString(),
    destinationId: place.destination ? place.destination.toString() : null,
    name: place.name,
    category: place.category,
    addressLabel: place.addressLabel || '',
    estimatedCostMinor: place.estimatedCostMinor ?? 0,
    currency: place.currency || 'INR',
  }
}

function formatWishlistEntry(doc, targetSummary = null) {
  return {
    id: doc._id.toString(),
    itemType: doc.itemType,
    targetId: doc.targetId.toString(),
    target: targetSummary,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  }
}

/**
 * Resolves an active catalog item by wishlist itemType so inactive or missing
 * entries cannot be saved and serialized payloads expose only public fields.
 */
async function resolveActiveTarget(itemType, targetId) {
  const objectId = new mongoose.Types.ObjectId(targetId)
  if (itemType === 'PACKAGE') {
    const pkg = await Package.findOne({ _id: objectId, isActive: true })
      .select('_id slug title category destination durationDays estimatedPriceInr estimatedPriceMinor availabilityMode')
      .lean()
    return pkg ? serializePackageTarget(pkg) : null
  }
  if (itemType === 'DESTINATION') {
    const dest = await Destination.findOne({ _id: objectId, active: true })
      .select('_id slug name stateRegion countryCode summary')
      .lean()
    return dest ? serializeDestinationTarget(dest) : null
  }
  if (itemType === 'PLACE') {
    const place = await Place.findOne({ _id: objectId, active: true })
      .select('_id destination name category addressLabel estimatedCostMinor currency')
      .lean()
    return place ? serializePlaceTarget(place) : null
  }
  return null
}

async function hydrateTargetsMap(rows) {
  const pkgIds = []
  const destIds = []
  const placeIds = []

  for (const row of rows) {
    if (row.itemType === 'PACKAGE') pkgIds.push(row.targetId)
    else if (row.itemType === 'DESTINATION') destIds.push(row.targetId)
    else if (row.itemType === 'PLACE') placeIds.push(row.targetId)
  }

  const [pkgs, dests, places] = await Promise.all([
    pkgIds.length > 0
      ? Package.find({ _id: { $in: pkgIds }, isActive: true })
          .select('_id slug title category destination durationDays estimatedPriceInr estimatedPriceMinor availabilityMode')
          .lean()
      : [],
    destIds.length > 0
      ? Destination.find({ _id: { $in: destIds }, active: true })
          .select('_id slug name stateRegion countryCode summary')
          .lean()
      : [],
    placeIds.length > 0
      ? Place.find({ _id: { $in: placeIds }, active: true })
          .select('_id destination name category addressLabel estimatedCostMinor currency')
          .lean()
      : [],
  ])

  const targetMap = new Map()
  for (const p of pkgs) targetMap.set(`PACKAGE:${p._id.toString()}`, serializePackageTarget(p))
  for (const d of dests) targetMap.set(`DESTINATION:${d._id.toString()}`, serializeDestinationTarget(d))
  for (const pl of places) targetMap.set(`PLACE:${pl._id.toString()}`, serializePlaceTarget(pl))
  return targetMap
}

async function listWishlist(req, res, next) {
  try {
    const filter = { user: req.user._id }
    if (typeof req.query.itemType === 'string' && req.query.itemType.trim() !== '') {
      const parsedType = wishlistItemTypeSchema.safeParse(req.query.itemType)
      if (!parsedType.success) {
        return sendError(
          res,
          400,
          `Invalid itemType. Must be one of: ${WISHLIST_ITEM_TYPES.join(', ')}.`
        )
      }
      filter.itemType = parsedType.data
    }

    const limit = parseBoundedLimit(req.query.limit, { defaultLimit: 50, maxLimit: 100 })
    const rows = await WishlistItem.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit)
      .lean()

    const targetMap = await hydrateTargetsMap(rows)
    const items = rows.map((row) =>
      formatWishlistEntry(row, targetMap.get(`${row.itemType}:${row.targetId.toString()}`) || null)
    )

    return sendSuccess(res, 200, {
      items,
      wishlist: items,
      count: items.length,
    })
  } catch (err) {
    return next(err)
  }
}

async function addWishlistItem(req, res, next) {
  try {
    const { itemType, targetId } = req.validatedBody

    const targetSummary = await resolveActiveTarget(itemType, targetId)
    if (!targetSummary) {
      return sendError(res, 404, 'Wishlist target not found or unavailable.')
    }

    const targetObjectId = new mongoose.Types.ObjectId(targetId)
    const existing = await WishlistItem.findOne({
      user: req.user._id,
      itemType,
      targetId: targetObjectId,
    }).lean()

    if (existing) {
      return sendSuccess(res, 200, {
        created: false,
        alreadySaved: true,
        message: 'Item is already in your wishlist.',
        item: formatWishlistEntry(existing, targetSummary),
      })
    }

    try {
      const created = await WishlistItem.create({
        user: req.user._id,
        itemType,
        targetId: targetObjectId,
      })

      return sendSuccess(res, 201, {
        created: true,
        alreadySaved: false,
        message: 'Added to wishlist.',
        item: formatWishlistEntry(created, targetSummary),
      })
    } catch (err) {
      if (err && err.code === 11000) {
        const concurrentExisting = await WishlistItem.findOne({
          user: req.user._id,
          itemType,
          targetId: targetObjectId,
        }).lean()
        if (concurrentExisting) {
          return sendSuccess(res, 200, {
            created: false,
            alreadySaved: true,
            message: 'Item is already in your wishlist.',
            item: formatWishlistEntry(concurrentExisting, targetSummary),
          })
        }
      }
      throw err
    }
  } catch (err) {
    return next(err)
  }
}

async function removeWishlistItem(req, res, next) {
  try {
    const parsedType = wishlistItemTypeSchema.safeParse(req.params.itemType)
    if (!parsedType.success) {
      return sendError(
        res,
        400,
        `Invalid itemType. Must be one of: ${WISHLIST_ITEM_TYPES.join(', ')}.`
      )
    }

    const rawTargetId = typeof req.params.targetId === 'string' ? req.params.targetId.trim() : ''
    if (!isCanonicalObjectId(rawTargetId)) {
      return sendError(res, 400, 'Invalid target identifier.')
    }

    const deleted = await WishlistItem.findOneAndDelete({
      user: req.user._id,
      itemType: parsedType.data,
      targetId: new mongoose.Types.ObjectId(rawTargetId),
    }).lean()

    if (!deleted) {
      return sendError(res, 404, 'Wishlist item not found.')
    }

    return sendSuccess(res, 200, {
      message: 'Removed from wishlist.',
      deleted: {
        id: deleted._id.toString(),
        itemType: deleted.itemType,
        targetId: deleted.targetId.toString(),
      },
    })
  } catch (err) {
    return next(err)
  }
}

module.exports = {
  listWishlist,
  addWishlistItem,
  removeWishlistItem,
}
