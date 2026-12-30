const { z } = require('zod')
const { WISHLIST_ITEM_TYPES } = require('../models/WishlistItem')
const { isValidObjectId } = require('../utils/apiResponse')

const CANONICAL_OBJECT_ID_REGEX = /^[a-fA-F0-9]{24}$/

function isCanonicalObjectId(value) {
  return typeof value === 'string' && CANONICAL_OBJECT_ID_REGEX.test(value) && isValidObjectId(value)
}

const wishlistItemTypeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .refine((val) => WISHLIST_ITEM_TYPES.includes(val), {
    message: `Invalid itemType. Must be one of: ${WISHLIST_ITEM_TYPES.join(', ')}.`,
  })

const addWishlistItemSchema = z.object({
  itemType: wishlistItemTypeSchema,
  targetId: z
    .string()
    .trim()
    .refine((val) => isCanonicalObjectId(val), {
      message: 'Invalid target identifier.',
    }),
})

module.exports = {
  CANONICAL_OBJECT_ID_REGEX,
  isCanonicalObjectId,
  wishlistItemTypeSchema,
  addWishlistItemSchema,
}
