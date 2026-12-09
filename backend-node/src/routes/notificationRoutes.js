const express = require('express')
const mongoose = require('mongoose')
const Notification = require('../models/Notification')
const { requireDatabase } = require('../middleware/dbReady')
const { requireAuth } = require('../middleware/auth')

const router = express.Router()

router.get('/', requireDatabase, requireAuth, async (req, res, next) => {
  try {
    const notifications = await Notification.find({ user: req.user._id })
      .sort({ createdAt: -1 })
      .limit(30)
      .lean()
    return res.status(200).json({
      success: true,
      notifications,
    })
  } catch (err) {
    return next(err)
  }
})

router.patch('/:id/read', requireDatabase, requireAuth, async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ success: false, message: 'Notification not found.' })
    }
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, user: req.user._id },
      { $set: { read: true } },
      { returnDocument: 'after' }
    )
    if (!notification) {
      return res.status(404).json({ success: false, message: 'Notification not found.' })
    }
    return res.status(200).json({ success: true, notification })
  } catch (err) {
    return next(err)
  }
})

module.exports = router
