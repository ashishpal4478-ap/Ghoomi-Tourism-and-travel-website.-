// =========================================
// 01. VALIDATION PATTERNS
// =========================================

export const EMAIL_PATTERN =
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export const USERNAME_PATTERN =
  /^[a-zA-Z0-9._]{4,20}$/

export const MOBILE_PATTERN =
  /^(?:\+91)?[6-9]\d{9}$/


// =========================================
// 02. PASSWORD VALIDATION RULES
// =========================================

export type PasswordRule = {
  id: string
  label: string
  message: string
  test: (value: string) => boolean
}

export const PASSWORD_RULES: PasswordRule[] = [
  {
    id: 'length',
    label: '8+ characters',
    message: 'Password must contain at least 8 characters',
    test: (v) => v.length >= 8
  },
  {
    id: 'upper',
    label: 'Uppercase letter',
    message: 'Password must include an uppercase letter',
    test: (v) => /[A-Z]/.test(v)
  },
  {
    id: 'lower',
    label: 'Lowercase letter',
    message: 'Password must include a lowercase letter',
    test: (v) => /[a-z]/.test(v)
  },
  {
    id: 'number',
    label: 'Number',
    message: 'Password must include a number',
    test: (v) => /\d/.test(v)
  },
  {
    id: 'special',
    label: 'Special character',
    message: 'Password must include a special character',
    test: (v) => /[^A-Za-z0-9\s]/.test(v)
  }
]


// =========================================
// 03. EMAIL VALIDATION
// =========================================

export function emailError(value: string) {
  const email = value.trim()

  if (!email) {
    return 'Email is required'
  }

  if (!EMAIL_PATTERN.test(email)) {
    return 'Please enter a valid email'
  }

  return undefined
}


// =========================================
// 04. USERNAME NORMALIZATION
// =========================================

export function normalizeUsername(value: string) {
  return value.trim().toLowerCase()
}


// =========================================
// 05. MOBILE NUMBER IDENTIFICATION
// =========================================

export function isMobileNumber(value: string) {
  const mobile = value.trim().replace(/[\s-]/g, '')

  return MOBILE_PATTERN.test(mobile)
}


// =========================================
// 06. USERNAME VALIDATION
// =========================================

export function usernameError(value: string) {
  const username = value.trim()

  if (!username) {
    return 'Username is required'
  }

  if (username.length < 4) {
    return 'Username must contain at least 4 characters'
  }

  if (username.length > 20) {
    return 'Username cannot exceed 20 characters'
  }

  if (/\s/.test(username)) {
    return 'Username cannot contain spaces'
  }

  if (!USERNAME_PATTERN.test(username)) {
    return 'Use only letters, numbers, underscores and dots'
  }

  if (isMobileNumber(username)) {
    return 'Username cannot be a mobile number'
  }

  return undefined
}


// =========================================
// 07. EXISTING SIGNUP PHONE VALIDATION
// =========================================

export function phoneError(value: string) {
  const phone = value.trim()

  if (!phone) {
    return 'Phone number is required'
  }

  if (!/^[6-9]\d{9}$/.test(phone)) {
    return 'Enter a valid 10-digit phone number'
  }

  return undefined
}


// =========================================
// 08. MOBILE NUMBER VALIDATION
// =========================================

export function mobileError(value: string) {
  if (!value.trim()) {
    return 'Mobile number is required'
  }

  if (!isMobileNumber(value)) {
    return 'Enter a valid mobile number'
  }

  return undefined
}


// =========================================
// 09. MOBILE NUMBER NORMALIZATION
// =========================================

export function normalizeMobileNumber(value: string) {
  const mobile = value.trim().replace(/[\s-]/g, '')

  if (!MOBILE_PATTERN.test(mobile)) {
    throw new Error('Invalid mobile number')
  }

  return mobile.startsWith('+91')
    ? mobile
    : `+91${mobile}`
}


// =========================================
// 10. USERNAME OR MOBILE LOGIN VALIDATION
// =========================================

export function loginIdentifierError(value: string) {
  const identifier = value.trim()

  if (!identifier) {
    return 'Enter your username or mobile number'
  }

  if (isMobileNumber(identifier)) {
    return undefined
  }

  if (!usernameError(identifier)) {
    return undefined
  }

  return 'Enter a valid username or mobile number'
}


// =========================================
// 11. LOGIN IDENTIFIER NORMALIZATION
// =========================================

export function normalizeLoginIdentifier(value: string) {
  if (loginIdentifierError(value)) {
    throw new Error('Invalid username or mobile number')
  }

  if (isMobileNumber(value)) {
    return normalizeMobileNumber(value)
  }

  return normalizeUsername(value)
}


// =========================================
// 12. PASSWORD VALIDATION
// =========================================

export function passwordError(value: string) {
  if (!value) {
    return 'Password is required'
  }

  return PASSWORD_RULES.find(
    (rule) => !rule.test(value)
  )?.message
}


// =========================================
// 13. ASYNC WAIT UTILITY
// =========================================

export const wait = (ms: number) =>
  new Promise<void>((resolve) =>
    setTimeout(resolve, ms)
  )