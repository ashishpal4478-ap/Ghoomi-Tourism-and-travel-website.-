const mongoose = require('mongoose')

const WISHLIST_ITEM_TYPES = ['PACKAGE', 'DESTINATION', 'PLACE']

const wishlistItemSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User is required'],
    },
    itemType: {
      type: String,
      enum: WISHLIST_ITEM_TYPES,
      required: [true, 'Wishlist item type is required'],
    },
    targetId: {
      type: mongoose.Schema.Types.ObjectId,
      required: [true, 'Target ID is required'],
    },
  },
  {
    collection: 'wishlist_items',
    timestamps: true,
  }
)

wishlistItemSchema.index(
  { user: 1, itemType: 1, targetId: 1 },
  { unique: true, name: 'uniq_user_wishlist_item' }
)
wishlistItemSchema.index({ user: 1, createdAt: -1 })

wishlistItemSchema.methods.toSafeJSON = function toSafeJSON() {
  return {
    id: this._id.toString(),
    itemType: this.itemType,
    targetId: this.targetId.toString(),
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  }
}

module.exports = {
  WishlistItem: mongoose.model('WishlistItem', wishlistItemSchema),
  WISHLIST_ITEM_TYPES,
}
