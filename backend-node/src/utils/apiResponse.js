const mongoose = require('mongoose')

function sendSuccess(res, status, body = {}) {
  return res.status(status).json({
    success: true,
    ...body,
  })
}

function sendError(res, status, message, extra = {}) {
  return res.status(status).json({
    success: false,
    message,
    ...extra,
  })
}

function isValidObjectId(id) {
  return Boolean(id) && mongoose.Types.ObjectId.isValid(id)
}

module.exports = {
  sendSuccess,
  sendError,
  isValidObjectId,
}
