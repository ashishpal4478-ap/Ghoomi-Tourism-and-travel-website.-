const crypto = require('crypto')
const bcrypt = require('bcryptjs')
const env = require('../config/env')
const User = require('../models/User')
const Notification = require('../models/Notification')
const { normalizeEmail, isValidEmail, sanitizeText } = require('../utils/normalize')
const { maskEmail } = require('../utils/mailer')

const GOOGLE_AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth'
const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token'
const GOOGLE_USERINFO_ENDPOINT = 'https://openidconnect.googleapis.com/v1/userinfo'

let customFetchImpl = null

function setOAuthFetchForTests(fetchImpl) {
  customFetchImpl = fetchImpl
}

function getFetch() {
  return customFetchImpl || global.fetch
}

function isPlaceholderOAuthValue(val) {
  if (!val) return true
  const lower = val.toLowerCase()
  return (
    lower.includes('placeholder') ||
    lower.includes('your-google-') ||
    lower.includes('replace_with_')
  )
}

function getOAuthConfig(override = null) {
  const cfg = override || env.googleOAuth || {}
  return {
    clientId: (cfg.clientId || '').trim(),
    clientSecret: (cfg.clientSecret || '').trim(),
    redirectUri: (cfg.redirectUri || '').trim(),
    frontendRedirectUri: (cfg.frontendRedirectUri || '').trim() || 'http://localhost:3000/login',
  }
}

function isGoogleOAuthConfigured(override = null) {
  const cfg = getOAuthConfig(override)
  return (
    !isPlaceholderOAuthValue(cfg.clientId) &&
    !isPlaceholderOAuthValue(cfg.clientSecret) &&
    Boolean(cfg.redirectUri)
  )
}

function generateOAuthState() {
  return crypto.randomBytes(32).toString('hex')
}

function isStateValid(receivedState, expectedState) {
  if (
    typeof receivedState !== 'string' ||
    typeof expectedState !== 'string' ||
    !receivedState ||
    !expectedState
  ) {
    return false
  }
  const bufA = Buffer.from(receivedState)
  const bufB = Buffer.from(expectedState)
  if (bufA.length !== bufB.length) {
    return false
  }
  return crypto.timingSafeEqual(bufA, bufB)
}

function buildGoogleAuthorizationUrl({ state, configOverride = null }) {
  const cfg = getOAuthConfig(configOverride)
  const url = new URL(GOOGLE_AUTH_ENDPOINT)
  url.searchParams.set('client_id', cfg.clientId)
  url.searchParams.set('redirect_uri', cfg.redirectUri)
  url.searchParams.set('response_type', 'code')
  url.searchParams.set('scope', 'openid profile email')
  url.searchParams.set('state', state)
  url.searchParams.set('access_type', 'online')
  url.searchParams.set('prompt', 'select_account')
  return url.toString()
}

function buildFrontendRedirectUrl({ status, message = '', mode = 'redirect', configOverride = null }) {
  const cfg = getOAuthConfig(configOverride)
  const resolvedStatus =
    status === 'success' ? 'success' : status === 'mfa_required' ? 'mfa_required' : 'error'
  if (mode === 'popup') {
    const popupTarget = new URL('/oauth/complete', cfg.frontendRedirectUri)
    popupTarget.searchParams.set('status', resolvedStatus)
    if (resolvedStatus !== 'success' && message) {
      popupTarget.searchParams.set('message', message)
    }
    return popupTarget.toString()
  }
  const target = new URL(cfg.frontendRedirectUri)
  target.searchParams.set('oauth', resolvedStatus)
  if (resolvedStatus !== 'success' && message) {
    target.searchParams.set('message', message)
  }
  return target.toString()
}

async function exchangeCodeForTokens({ code, configOverride = null }) {
  const cfg = getOAuthConfig(configOverride)
  const fetchFn = getFetch()
  if (typeof fetchFn !== 'function') {
    throw new Error('HTTP client unavailable for OAuth token exchange.')
  }

  const body = new URLSearchParams({
    code,
    client_id: cfg.clientId,
    client_secret: cfg.clientSecret,
    redirect_uri: cfg.redirectUri,
    grant_type: 'authorization_code',
  })

  const response = await fetchFn(GOOGLE_TOKEN_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  })

  const data = await response.json().catch(() => null)
  if (!response.ok || !data || typeof data.access_token !== 'string' || !data.access_token) {
    const err = new Error('Unable to verify authorization code with Google.')
    err.code = 'OAUTH_TOKEN_EXCHANGE_FAILED'
    throw err
  }

  return data
}

async function fetchGoogleUserInfo({ accessToken }) {
  const fetchFn = getFetch()
  if (typeof fetchFn !== 'function') {
    throw new Error('HTTP client unavailable for Google userinfo request.')
  }

  const response = await fetchFn(GOOGLE_USERINFO_ENDPOINT, {
    method: 'GET',
    headers: { Authorization: `Bearer ${accessToken}` },
  })

  const profile = await response.json().catch(() => null)
  if (!response.ok || !profile || typeof profile !== 'object') {
    const err = new Error('Unable to retrieve profile information from Google.')
    err.code = 'OAUTH_USERINFO_FAILED'
    throw err
  }

  const email = normalizeEmail(profile.email)
  if (!isValidEmail(email)) {
    const err = new Error('Google account did not provide a valid email address.')
    err.code = 'OAUTH_EMAIL_MISSING'
    throw err
  }

  if (profile.email_verified !== true) {
    const err = new Error('Your Google account email address is not verified.')
    err.code = 'OAUTH_EMAIL_UNVERIFIED'
    throw err
  }

  const sub = typeof profile.sub === 'string' ? profile.sub.trim() : ''
  if (!sub) {
    const err = new Error('Google account did not provide a valid subject identifier.')
    err.code = 'OAUTH_SUB_MISSING'
    throw err
  }

  return {
    sub,
    email,
    name: sanitizeText(profile.name || '', 120) || email.split('@')[0],
    picture: typeof profile.picture === 'string' ? profile.picture.trim().slice(0, 1000) : '',
    emailVerified: true,
  }
}

/**
 * Mirrors Java CustomOAuth2UserService + AuthService.processOAuthUser invariants:
 * - New accounts strictly receive USER role (never elevated).
 * - Existing accounts are linked without overwriting existing passwordHash.
 * - Deactivated accounts (isActive === false) are rejected.
 * - Users without phone numbers are handled cleanly via optional User.phone.
 */
async function processGoogleOAuthUser({ sub, email, name, picture }) {
  const normalizedEmail = normalizeEmail(email)
  if (!isValidEmail(normalizedEmail)) {
    const err = new Error('Google account did not provide a valid email address.')
    err.code = 'OAUTH_EMAIL_MISSING'
    throw err
  }

  const cleanName = sanitizeText(name || '', 120) || normalizedEmail.split('@')[0]
  const cleanPicture = typeof picture === 'string' ? picture.trim().slice(0, 1000) : ''
  const cleanSub = typeof sub === 'string' && sub.trim() ? sub.trim() : ''
  if (!cleanSub) {
    const err = new Error('Google account did not provide a valid subject identifier.')
    err.code = 'OAUTH_SUB_MISSING'
    throw err
  }

  let user = await User.findOne({ googleSub: cleanSub }).select('+passwordHash')
  if (!user) {
    user = await User.findOne({ email: normalizedEmail }).select('+passwordHash')
  }

  if (user) {
    if (user.googleSub && user.googleSub !== cleanSub) {
      const err = new Error('This email is already linked to a different Google account.')
      err.code = 'OAUTH_SUBJECT_MISMATCH'
      throw err
    }

    const isPendingEmailVerification = !user.isActive && user.verificationStatus === 'PENDING_EMAIL'
    if (!user.isActive && !isPendingEmailVerification) {
      const err = new Error('Your account has been deactivated. Please contact support.')
      err.code = 'ACCOUNT_DISABLED'
      throw err
    }

    if (isPendingEmailVerification) {
      user.isActive = true
      user.verificationStatus = 'VERIFIED'
      user.signupOtp = undefined
    }

    if (user.pendingEmail === normalizedEmail) {
      user.pendingEmail = undefined
      user.pendingEmailOtp = undefined
    }

    if (!user.emailVerifiedAt) {
      user.emailVerifiedAt = new Date()
    }

    const providers = Array.isArray(user.authProviders) ? [...user.authProviders] : ['local']
    if (!providers.includes('google')) {
      providers.push('google')
      user.authProviders = providers
    }

    if (!user.googleSub && cleanSub) {
      user.googleSub = cleanSub
    }

    if (!user.name && cleanName.length >= 2) {
      user.name = cleanName
    }

    if (!user.avatarUrl && cleanPicture) {
      user.avatarUrl = cleanPicture
    }

    user.lastLoginAt = new Date()
    await user.save()

    if (env.nodeEnv !== 'test') {
      console.info(`[OAUTH] Linked/authenticated existing user via Google: email=${maskEmail(normalizedEmail)}`)
    }

    return user
  }

  const fallbackName = cleanName.length >= 2 ? cleanName : 'GHOOMI Traveller'
  const unusablePasswordHash = await bcrypt.hash(crypto.randomUUID(), 12)

  user = new User({
    name: fallbackName,
    email: normalizedEmail,
    // phone intentionally omitted (undefined) for OAuth users without phone numbers
    passwordHash: unusablePasswordHash,
    tokenVersion: 0,
    accountType: 'traveller',
    role: 'USER', // Strictly enforce USER role
    authProviders: ['google'],
    googleSub: cleanSub,
    emailVerifiedAt: new Date(),
    verificationStatus: 'VERIFIED',
    avatarUrl: cleanPicture,
    isActive: true,
    lastLoginAt: new Date(),
  })

  await user.save()

  await Notification.create({
    user: user._id,
    type: 'ACCOUNT',
    title: 'Welcome to GHOOMI',
    message: 'Your GHOOMI traveller account was created via Google Sign-In.',
  }).catch(() => {})

  if (env.nodeEnv !== 'test') {
    console.info(`[OAUTH] Registered new USER via Google: email=${maskEmail(normalizedEmail)}`)
  }

  return user
}

module.exports = {
  isGoogleOAuthConfigured,
  generateOAuthState,
  isStateValid,
  buildGoogleAuthorizationUrl,
  buildFrontendRedirectUrl,
  exchangeCodeForTokens,
  fetchGoogleUserInfo,
  processGoogleOAuthUser,
  setOAuthFetchForTests,
}
