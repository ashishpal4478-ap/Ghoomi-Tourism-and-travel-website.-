const crypto = require('crypto')
const jwt = require('jsonwebtoken')
const env = require('../config/env')
const User = require('../models/User')

const SESSION_COOKIE = 'ghoomi_session'
const RESET_GRANT_COOKIE = 'ghoomi_reset_grant'
const MFA_CHALLENGE_COOKIE = 'ghoomi_mfa_challenge'
const CSRF_COOKIE = 'XSRF-TOKEN'
const OAUTH_STATE_COOKIE = 'ghoomi_oauth_state'
const OAUTH_MODE_COOKIE = 'ghoomi_oauth_mode'

function cookieOptions(maxAgeMs, httpOnly = true) {
  return {
    httpOnly,
    secure: env.cookieSecure,
    sameSite: 'lax',
    path: '/',
    maxAge: maxAgeMs,
  }
}

function getTokenVersion(user) {
  return Number.isInteger(user?.tokenVersion) ? user.tokenVersion : 0
}

function signSessionToken(user, rememberMe = false, { mfaVerified = false } = {}) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
      tv: getTokenVersion(user),
      mfa: Boolean(mfaVerified),
      type: 'session',
    },
    env.jwtSecret,
    { algorithm: 'HS256', expiresIn: rememberMe ? env.jwtExpiresIn : '1d' }
  )
}

function setSessionCookie(res, user, rememberMe = false, opts = {}) {
  const token = signSessionToken(user, rememberMe, opts)
  const maxAgeMs = rememberMe ? 7 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000
  res.cookie(SESSION_COOKIE, token, cookieOptions(maxAgeMs, true))
  setCsrfCookie(res, maxAgeMs)
  return token
}

function signMfaChallengeToken(user, rememberMe = false) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      tv: getTokenVersion(user),
      rememberMe: Boolean(rememberMe),
      type: 'mfa_challenge',
    },
    env.jwtSecret,
    { algorithm: 'HS256', expiresIn: '5m' }
  )
}

function setMfaChallengeCookie(res, user, rememberMe = false) {
  const token = signMfaChallengeToken(user, rememberMe)
  res.cookie(MFA_CHALLENGE_COOKIE, token, cookieOptions(5 * 60 * 1000, true))
  setCsrfCookie(res, 5 * 60 * 1000)
  return token
}

function clearMfaChallengeCookie(res) {
  res.clearCookie(MFA_CHALLENGE_COOKIE, {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: 'lax',
    path: '/',
  })
}

function verifyMfaChallengeToken(token) {
  const decoded = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] })
  if (!decoded || decoded.type !== 'mfa_challenge' || !decoded.sub) {
    return null
  }
  return decoded
}

function clearSessionCookie(res) {
  res.clearCookie(SESSION_COOKIE, {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: 'lax',
    path: '/',
  })
}

function setOAuthStateCookie(res, state) {
  res.cookie(OAUTH_STATE_COOKIE, state, cookieOptions(10 * 60 * 1000, true))
}

function clearOAuthStateCookie(res) {
  res.clearCookie(OAUTH_STATE_COOKIE, {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: 'lax',
    path: '/',
  })
}

function setOAuthModeCookie(res, mode) {
  res.cookie(OAUTH_MODE_COOKIE, mode, cookieOptions(10 * 60 * 1000, true))
}

function clearOAuthModeCookie(res) {
  res.clearCookie(OAUTH_MODE_COOKIE, {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: 'lax',
    path: '/',
  })
}

function setCsrfCookie(res, maxAgeMs = 24 * 60 * 60 * 1000) {
  const csrfToken = crypto.randomBytes(24).toString('hex')
  res.cookie(CSRF_COOKIE, csrfToken, cookieOptions(maxAgeMs, false))
  return csrfToken
}

function clearCsrfCookie(res) {
  res.clearCookie(CSRF_COOKIE, {
    httpOnly: false,
    secure: env.cookieSecure,
    sameSite: 'lax',
    path: '/',
  })
}

function signResetGrantToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      email: user.email,
      tv: getTokenVersion(user),
      type: 'password_reset_grant',
    },
    env.resetTokenSecret,
    { algorithm: 'HS256', expiresIn: '10m' }
  )
}

function verifyResetGrantToken(token) {
  const decoded = jwt.verify(token, env.resetTokenSecret, { algorithms: ['HS256'] })
  if (!decoded || decoded.type !== 'password_reset_grant' || !decoded.sub) {
    return null
  }
  return decoded
}

function setResetGrantCookie(res, user) {
  const token = signResetGrantToken(user)
  res.cookie(RESET_GRANT_COOKIE, token, cookieOptions(10 * 60 * 1000, true))
  setCsrfCookie(res, 10 * 60 * 1000)
  return token
}

function clearResetGrantCookie(res) {
  res.clearCookie(RESET_GRANT_COOKIE, {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: 'lax',
    path: '/',
  })
}

function extractSessionToken(req) {
  if (req.cookies && req.cookies[SESSION_COOKIE]) {
    return req.cookies[SESSION_COOKIE]
  }
  const authHeader = req.headers.authorization
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim()
  }
  return null
}

function verifySessionJwt(token) {
  const decoded = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] })
  if (!decoded || decoded.type !== 'session' || !decoded.sub) {
    return null
  }
  return decoded
}

function hasMatchingTokenVersion(decoded, user) {
  const tokenVersion = typeof decoded.tv === 'number' ? decoded.tv : 0
  return tokenVersion === getTokenVersion(user)
}

async function requireAuth(req, res, next) {
  try {
    const token = extractSessionToken(req)
    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Please register or login first.',
      })
    }

    const decoded = verifySessionJwt(token)
    if (!decoded) {
      return res.status(401).json({
        success: false,
        message: 'Please register or login first.',
      })
    }

    const user = await User.findById(decoded.sub)
    if (!user || !user.isActive || !hasMatchingTokenVersion(decoded, user)) {
      return res.status(401).json({
        success: false,
        message: 'Please register or login first.',
      })
    }

    req.user = user
    req.authClaims = {
      iat: typeof decoded.iat === 'number' ? decoded.iat : 0,
      role: user.role,
      mfaVerified: Boolean(decoded.mfa),
    }
    return next()
  } catch {
    return res.status(401).json({
      success: false,
      message: 'Please register or login first.',
    })
  }
}

async function optionalAuth(req, _res, next) {
  try {
    const token = extractSessionToken(req)
    if (!token) {
      req.user = null
      return next()
    }
    const decoded = verifySessionJwt(token)
    if (decoded) {
      const user = await User.findById(decoded.sub)
      req.user = user && user.isActive && hasMatchingTokenVersion(decoded, user) ? user : null
    } else {
      req.user = null
    }
  } catch {
    req.user = null
  }
  return next()
}

module.exports = {
  SESSION_COOKIE,
  RESET_GRANT_COOKIE,
  MFA_CHALLENGE_COOKIE,
  CSRF_COOKIE,
  OAUTH_STATE_COOKIE,
  OAUTH_MODE_COOKIE,
  setSessionCookie,
  clearSessionCookie,
  setMfaChallengeCookie,
  clearMfaChallengeCookie,
  verifyMfaChallengeToken,
  setOAuthStateCookie,
  clearOAuthStateCookie,
  setOAuthModeCookie,
  clearOAuthModeCookie,
  setCsrfCookie,
  clearCsrfCookie,
  setResetGrantCookie,
  clearResetGrantCookie,
  verifyResetGrantToken,
  extractSessionToken,
  verifySessionJwt,
  requireAuth,
  optionalAuth,
}
