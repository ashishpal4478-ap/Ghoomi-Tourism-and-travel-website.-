const crypto = require('crypto')
const env = require('../config/env')
const { CSRF_COOKIE, SESSION_COOKIE, RESET_GRANT_COOKIE, MFA_CHALLENGE_COOKIE } = require('./auth')

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

function safeTokenEquals(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) {
    return false
  }
  const bufA = Buffer.from(a)
  const bufB = Buffer.from(b)
  if (bufA.length !== bufB.length) {
    return false
  }
  return crypto.timingSafeEqual(bufA, bufB)
}

function isAllowedOrigin(origin) {
  return env.corsAllowedOrigins.includes(origin)
}

/**
 * Protects cookie-authenticated mutating endpoints against CSRF via:
 * 1) Origin / Referer allowlist check
 * 2) Sec-Fetch-Site cross-site rejection (unless origin is explicitly allowed)
 * 3) Double-submit XSRF-TOKEN cookie vs X-XSRF-TOKEN header validation when CSRF cookie is present
 */
function csrfAndOriginGuard(req, res, next) {
  if (!MUTATING_METHODS.has(req.method)) {
    return next()
  }

  if (req.headers['sec-fetch-site'] === 'cross-site') {
    return res.status(403).json({
      success: false,
      message: 'Cross-site requests are blocked by CSRF policy.',
    })
  }

  const origin = req.headers.origin
  if (typeof origin === 'string') {
    if (!origin || origin === 'null' || !isAllowedOrigin(origin)) {
      return res.status(403).json({
        success: false,
        message: 'Origin not allowed by CSRF policy.',
      })
    }
  } else if (typeof req.headers.referer === 'string') {
    try {
      const refOrigin = new URL(req.headers.referer).origin
      if (!isAllowedOrigin(refOrigin)) {
        return res.status(403).json({
          success: false,
          message: 'Referer not allowed by CSRF policy.',
        })
      }
    } catch {
      return res.status(403).json({
        success: false,
        message: 'Invalid referer header.',
      })
    }
  }

  const csrfCookie = req.cookies && req.cookies[CSRF_COOKIE]
  const hasCookieCredential = Boolean(
    req.cookies &&
      (req.cookies[SESSION_COOKIE] || req.cookies[RESET_GRANT_COOKIE] || req.cookies[MFA_CHALLENGE_COOKIE])
  )
  if (csrfCookie || hasCookieCredential) {
    const csrfHeader = req.headers['x-xsrf-token']
    if (!csrfCookie || !safeTokenEquals(csrfCookie, csrfHeader)) {
      return res.status(403).json({
        success: false,
        message: 'Invalid or missing CSRF token.',
      })
    }
  }

  return next()
}

module.exports = { csrfAndOriginGuard }
