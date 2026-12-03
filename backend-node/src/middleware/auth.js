const jwt = require('jsonwebtoken')
const env = require('../config/env')
const User = require('../models/User')

const SESSION_COOKIE = 'ghoomi_session'
const RESET_GRANT_COOKIE = 'ghoomi_reset_grant'

function cookieOptions(maxAgeMs) {
  return {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: 'lax',
    path: '/',
    maxAge: maxAgeMs,
  }
}

function signSessionToken(user, rememberMe = false) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
      type: 'session',
    },
    env.jwtSecret,
    { expiresIn: rememberMe ? env.jwtExpiresIn : '1d' }
  )
}

function setSessionCookie(res, user, rememberMe = false) {
  const token = signSessionToken(user, rememberMe)
  const maxAgeMs = rememberMe ? 7 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000
  res.cookie(SESSION_COOKIE, token, cookieOptions(maxAgeMs))
  return token
}

function clearSessionCookie(res) {
  res.clearCookie(SESSION_COOKIE, {
    httpOnly: true,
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
      type: 'password_reset_grant',
    },
    env.resetTokenSecret || env.jwtSecret,
    { expiresIn: '10m' }
  )
}

function setResetGrantCookie(res, user) {
  const token = signResetGrantToken(user)
  res.cookie(RESET_GRANT_COOKIE, token, cookieOptions(10 * 60 * 1000))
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

async function requireAuth(req, res, next) {
  try {
    const token = extractSessionToken(req)
    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Please register or login first.',
      })
    }

    const decoded = jwt.verify(token, env.jwtSecret)
    if (!decoded || decoded.type !== 'session' || !decoded.sub) {
      return res.status(401).json({
        success: false,
        message: 'Please register or login first.',
      })
    }

    const user = await User.findById(decoded.sub)
    if (!user || !user.isActive) {
      return res.status(401).json({
        success: false,
        message: 'Please register or login first.',
      })
    }

    req.user = user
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
    const decoded = jwt.verify(token, env.jwtSecret)
    if (decoded && decoded.type === 'session' && decoded.sub) {
      const user = await User.findById(decoded.sub)
      req.user = user && user.isActive ? user : null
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
  setSessionCookie,
  clearSessionCookie,
  setResetGrantCookie,
  clearResetGrantCookie,
  requireAuth,
  optionalAuth,
}
