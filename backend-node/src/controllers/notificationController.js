const Notification = require('../models/Notification')
const { sendSuccess, sendError, isValidObjectId } = require('../utils/apiResponse')

async function listNotifications(req, res, next) {
  try {
    const notifications = await Notification.find({ user: req.user._id })
      .sort({ createdAt: -1 })
      .limit(30)
      .lean()
    return sendSuccess(res, 200, { notifications })
  } catch (err) {
    return next(err)
  }
}

async function markNotificationRead(req, res, next) {
  try {
    if (!isValidObjectId(req.params.id)) {
      return sendError(res, 404, 'Notification not found.')
    }
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, user: req.user._id },
      { $set: { read: true } },
      { returnDocument: 'after' }
    )
    if (!notification) {
      return sendError(res, 404, 'Notification not found.')
    }
    return sendSuccess(res, 200, { notification })
  } catch (err) {
    return next(err)
  }
}

module.exports = {
  listNotifications,
  markNotificationRead,
}
