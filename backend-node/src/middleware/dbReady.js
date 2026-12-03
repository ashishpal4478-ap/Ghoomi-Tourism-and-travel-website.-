const mongoose = require('mongoose')

function requireDatabase(req, res, next) {
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({
      success: false,
      message: 'Database service is unavailable. Please check your MongoDB connection and try again.',
    })
  }
  return next()
}

module.exports = { requireDatabase }
