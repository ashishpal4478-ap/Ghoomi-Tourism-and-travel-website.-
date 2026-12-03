const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function normalizeEmail(raw) {
  if (typeof raw !== 'string') return ''
  return raw.trim().toLowerCase()
}

function isValidEmail(email) {
  return EMAIL_REGEX.test(email) && email.length <= 254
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

module.exports = {
  normalizeEmail,
  isValidEmail,
  normalizePhone,
  passwordStrengthError,
  sanitizeText,
}
