const crypto = require('crypto')

const SAFE_REQUEST_ID_REGEX = /^[A-Za-z0-9._-]{8,64}$/

/**
 * Generates or validates an incoming X-Request-Id header so every request
 * carries a bounded, header-safe correlation ID across logs and responses.
 */
function requestIdMiddleware(req, res, next) {
  const incoming = typeof req.headers['x-request-id'] === 'string' ? req.headers['x-request-id'].trim() : ''
  const requestId = SAFE_REQUEST_ID_REGEX.test(incoming) ? incoming : crypto.randomUUID()
  req.requestId = requestId
  res.setHeader('X-Request-Id', requestId)
  return next()
}

module.exports = {
  requestIdMiddleware,
}
