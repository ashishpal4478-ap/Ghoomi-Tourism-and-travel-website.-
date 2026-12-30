export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export const USERNAME_PATTERN = /^[a-z0-9._]{4,20}$/i
export const MOBILE_PATTERN = /^(\+91[6-9]\d{9}|91[6-9]\d{9}|[6-9]\d{9}|\+[1-9]\d{9,14})$/

export type PasswordRule = {
  id: string
  label: string
  message: string
  test: (value: string) => boolean
}

export const PASSWORD_RULES: PasswordRule[] = [
  { id: 'length', label: '8+ characters', message: 'Password must contain at least 8 characters', test: (v) => v.length >= 8 },
  { id: 'upper', label: 'Uppercase letter', message: 'Password must include an uppercase letter', test: (v) => /[A-Z]/.test(v) },
  { id: 'lower', label: 'Lowercase letter', message: 'Password must include a lowercase letter', test: (v) => /[a-z]/.test(v) },
  { id: 'number', label: 'Number', message: 'Password must include a number', test: (v) => /\d/.test(v) },
  { id: 'special', label: 'Special character', message: 'Password must include a special character', test: (v) => /[^A-Za-z0-9\s]/.test(v) },
]

export function emailError(value: string) {
  const email = value.trim()
  if (!email) return 'Email is required'
  if (!EMAIL_PATTERN.test(email)) return 'Please enter a valid email'
  return undefined
}

export function normalizeUsername(value: string) {
  return value.trim().toLowerCase()
}

export function isMobileNumber(value: string) {
  const mobile = value.trim().replace(/[\s\-()]/g, '')
  return MOBILE_PATTERN.test(mobile)
}

export function usernameError(value: string) {
  const username = value.trim()
  if (!username) return 'Username is required'
  if (username.length < 4) return 'Username must contain at least 4 characters'
  if (username.length > 20) return 'Username cannot exceed 20 characters'
  if (/\s/.test(username)) return 'Username cannot contain spaces'
  if (!USERNAME_PATTERN.test(username)) return 'Use only letters, numbers, underscores and dots'
  if (isMobileNumber(username)) return 'Username cannot be a mobile number'
  return undefined
}

export function phoneError(value: string) {
  const phone = value.trim()
  if (!phone) return 'Phone number is required'
  if (!/^[6-9]\d{9}$/.test(phone)) return 'Enter a valid 10-digit phone number'
  return undefined
}

export function mobileError(value: string) {
  if (!value.trim()) return 'Mobile number is required'
  if (!isMobileNumber(value)) return 'Enter a valid mobile number'
  return undefined
}

export function normalizeMobileNumber(value: string) {
  const mobile = value.trim().replace(/[\s\-()]/g, '')
  if (!MOBILE_PATTERN.test(mobile)) {
    throw new Error('Invalid mobile number')
  }
  if (/^[6-9]\d{9}$/.test(mobile)) return `+91${mobile}`
  if (/^91[6-9]\d{9}$/.test(mobile)) return `+${mobile}`
  return mobile
}

export function loginIdentifierError(value: string) {
  const identifier = value.trim()
  if (!identifier) return 'Enter your email, username, or mobile number'
  if (identifier.includes('@')) {
    return emailError(identifier)
  }
  if (isMobileNumber(identifier)) {
    return undefined
  }
  if (!usernameError(identifier)) {
    return undefined
  }
  return 'Enter a valid email, username, or mobile number'
}

export function normalizeLoginIdentifier(value: string) {
  const trimmed = value.trim()
  if (loginIdentifierError(trimmed)) {
    throw new Error('Invalid email, username, or mobile number')
  }
  if (trimmed.includes('@')) {
    return trimmed.toLowerCase()
  }
  if (isMobileNumber(trimmed)) {
    return normalizeMobileNumber(trimmed)
  }
  return normalizeUsername(trimmed)
}

export function passwordError(value: string) {
  if (!value) return 'Password is required'
  return PASSWORD_RULES.find((rule) => !rule.test(value))?.message
}

export const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))
