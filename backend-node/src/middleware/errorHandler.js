const { sanitizeLogText } = require('../utils/normalize')

function errorHandler(err, req, res, _next) {
  if (err && err.name === 'ValidationError') {
    const firstMsg = Object.values(err.errors || {})[0]?.message
    return res.status(400).json({
      success: false,
      message: firstMsg || 'Invalid information. Please check your details.',
    })
  }

  if (err && err.name === 'CastError') {
    return res.status(400).json({
      success: false,
      message: 'Invalid resource identifier.',
    })
  }

  if (err && err.code === 11000) {
    return res.status(409).json({
      success: false,
      message: 'A record with these unique details already exists.',
    })
  }

  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({
      success: false,
      message: 'Invalid information. Please check your details.',
    })
  }

  if (err && (err.type === 'entity.too.large' || err.status === 413)) {
    return res.status(413).json({
      success: false,
      message: 'Request payload is too large.',
    })
  }

  if (err && err.message === 'CORS_ORIGIN_BLOCKED') {
    return res.status(403).json({
      success: false,
      message: 'Origin not allowed by CORS policy.',
    })
  }

  const reqTag = req && req.requestId ? ` [${req.requestId}]` : ''
  console.error(`[API Error]${reqTag}`, sanitizeLogText(err && err.message ? err.message : 'Unknown error'))
  return res.status(500).json({
    success: false,
    message: 'Something went wrong. Please try again.',
    ...(req && req.requestId ? { requestId: req.requestId } : {}),
  })
}

module.exports = { errorHandler }
