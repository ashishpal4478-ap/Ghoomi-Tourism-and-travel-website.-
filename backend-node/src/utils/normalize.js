const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const USERNAME_REGEX = /^[a-z0-9._]{4,20}$/
const PHONE_E164_REGEX = /^\+?[1-9]\d{9,14}$/

function normalizeEmail(raw) {
  if (typeof raw !== 'string') return ''
  return raw.trim().toLowerCase()
}

function isValidEmail(email) {
  return EMAIL_REGEX.test(email) && email.length <= 254
}

/**
 * Normalizes a username to trimmed lowercase.
 */
function normalizeUsername(raw) {
  if (typeof raw !== 'string') return ''
  return raw.trim().toLowerCase()
}

/**
 * Normalizes Indian 10-digit numbers (6-9xxxxxxxxx) or E.164 phone numbers.
 * Returns normalized E.164 string (e.g. "+919876543210") or null if invalid.
 */
function normalizePhone(raw) {
  if (typeof raw !== 'string') return null
  const cleaned = raw.trim().replace(/[\s\-()]/g, '')
  if (!cleaned) return null

  if (/^[6-9]\d{9}$/.test(cleaned)) {
    return `+91${cleaned}`
  }
  if (/^91[6-9]\d{9}$/.test(cleaned)) {
    return `+${cleaned}`
  }
  if (/^\+[1-9]\d{9,14}$/.test(cleaned)) {
    return cleaned
  }
  return null
}

/**
 * Validates username format and ensures it cannot collide with a mobile number.
 * Returns an error message string or null if valid.
 */
function usernameValidationError(raw) {
  if (typeof raw !== 'string') return 'Username is required'
  const trimmed = raw.trim()
  if (!trimmed) return 'Username is required'
  if (trimmed.length < 4) return 'Username must contain at least 4 characters'
  if (trimmed.length > 20) return 'Username cannot exceed 20 characters'
  if (/\s/.test(trimmed)) return 'Username cannot contain spaces'

  const normalized = trimmed.toLowerCase()
  if (!USERNAME_REGEX.test(normalized)) {
    return 'Use only letters, numbers, underscores and dots'
  }
  if (normalizePhone(normalized)) {
    return 'Username cannot be a mobile number'
  }
  return null
}

function isValidUsername(raw) {
  return usernameValidationError(raw) === null
}

/**
 * Classifies a raw login identifier into email, phone, username, or invalid.
 */
function classifyLoginIdentifier(raw) {
  if (typeof raw !== 'string') return { type: 'invalid' }
  const trimmed = raw.trim()
  if (!trimmed || trimmed.length > 254) return { type: 'invalid' }

  if (trimmed.includes('@')) {
    const email = normalizeEmail(trimmed)
    return isValidEmail(email) ? { type: 'email', value: email } : { type: 'invalid' }
  }

  const normalizedPhone = normalizePhone(trimmed)
  if (normalizedPhone) {
    return { type: 'phone', value: normalizedPhone }
  }

  const username = normalizeUsername(trimmed)
  if (isValidUsername(username)) {
    return { type: 'username', value: username }
  }

  return { type: 'invalid' }
}

function passwordStrengthError(password) {
  if (typeof password !== 'string' || !password) {
    return 'Password is required'
  }
  if (password.length < 8) {
    return 'Password must contain at least 8 characters'
  }
  if (!/[A-Z]/.test(password)) {
    return 'Password must include an uppercase letter'
  }
  if (!/[a-z]/.test(password)) {
    return 'Password must include a lowercase letter'
  }
  if (!/\d/.test(password)) {
    return 'Password must include a number'
  }
  if (!/[^A-Za-z0-9\s]/.test(password)) {
    return 'Password must include a special character'
  }
  return null
}

function sanitizeText(raw, maxLen = 500) {
  if (typeof raw !== 'string') return ''
  return raw.replace(/[<>]/g, '').trim().slice(0, maxLen)
}

function isSafeIntegerMinor(val) {
  return typeof val === 'number' && Number.isInteger(val) && Number.isSafeInteger(val) && val >= 0
}

/**
 * Redacts PII (emails, phone numbers), database URIs, and bearer/JWT tokens
 * from strings before writing diagnostic or error logs.
 */
function sanitizeLogText(raw, maxLen = 300) {
  if (typeof raw !== 'string') return 'Unknown error'
  return raw
    .replace(/mongodb(?:\+srv)?:\/\/[^\s'"]+/gi, 'mongodb://[REDACTED]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g, '[JWT_REDACTED]')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[EMAIL_REDACTED]')
    .replace(/(?:\+91|91)?[6-9]\d{9}\b|\+\d{10,15}\b/g, '[PHONE_REDACTED]')
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .slice(0, maxLen)
}

module.exports = {
  EMAIL_REGEX,
  USERNAME_REGEX,
  PHONE_E164_REGEX,
  normalizeEmail,
  isValidEmail,
  normalizeUsername,
  usernameValidationError,
  isValidUsername,
  normalizePhone,
  classifyLoginIdentifier,
  passwordStrengthError,
  sanitizeText,
  isSafeIntegerMinor,
  sanitizeLogText,
}
