const express = require('express')
const { requireDatabase } = require('../middleware/dbReady')
const { requireAuth } = require('../middleware/auth')
const { validateBody } = require('../middleware/validate')
const { addWishlistItemSchema } = require('../validators')
const {
  listWishlist,
  addWishlistItem,
  removeWishlistItem,
} = require('../controllers/wishlistController')

const router = express.Router()

router.get('/', requireDatabase, requireAuth, listWishlist)
router.post('/', requireDatabase, requireAuth, validateBody(addWishlistItemSchema), addWishlistItem)
router.delete('/:itemType/:targetId', requireDatabase, requireAuth, removeWishlistItem)

module.exports = router
