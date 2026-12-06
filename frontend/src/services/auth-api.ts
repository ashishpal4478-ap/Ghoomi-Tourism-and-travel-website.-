/**
 * GHOOMI Authentication API Integration
 *
 * Uses HTTP-only session cookies managed by the backend.
 * Supports existing authentication and prepares username/mobile login.
 */

// =========================================
// 01. API RESPONSE TYPES
// =========================================

export type ApiSuccess = {
  success: true
  message?: string
}

// =========================================
// 02. USER PREFERENCES
// =========================================

export type UserPreferences = {
  preferredCity: string
  travelStyle:
    | 'relaxed'
    | 'balanced'
    | 'adventure'
    | 'luxury'
    | 'budget'

  currency: string
  emergencyContactName: string
  emergencyContactPhone: string
}

// =========================================
// 03. AUTHENTICATED USER
// =========================================

export type AuthUser = {
  id: string
  name: string

  // Optional for existing accounts during migration
  username?: string

  email: string
  phone: string

  accountType:
    | 'traveller'
    | 'partner_application'

  role:
    | 'USER'
    | 'PARTNER_APPLICANT'
    | 'ADMIN'

  businessCategories?: string[]

  businessDetails?: {
    businessName?: string
    businessType?: string
    city?: string
  } | null

  preferences: UserPreferences

  isActive: boolean

  lastLoginAt?: string | null
  createdAt?: string
  updatedAt?: string
}

export type AuthResponse = ApiSuccess & {
  user: AuthUser
}

// =========================================
// 04. REGISTRATION INPUT
// =========================================

export type RegistrationInput = {
  name: string

  // Optional temporarily for backward compatibility
  username?: string

  email: string
  phone: string
  password: string

  accountType:
    | 'traveller'
    | 'partner_application'

  businessCategories?: string[]

  businessDetails?: {
    businessName: string
    businessType: string
    city: string
  }
}

// New registration requires a username

export type UsernameRegistrationInput =
  RegistrationInput & {
    username: string
  }

// =========================================
// 05. LOGIN INPUT TYPES
// =========================================

// Existing email-password login

export type LoginInput = {
  email: string
  password: string
  rememberMe: boolean
}

// New username/mobile login

export type IdentifierLoginInput = {
  identifier: string
  password: string
  rememberMe: boolean
}

// =========================================
// 06. USERNAME AVAILABILITY RESPONSE
// =========================================

export type UsernameAvailabilityResponse =
  ApiSuccess & {
    username: string
    available: boolean
  }

// =========================================
// 07. AUTHENTICATION API CONFIGURATION
// =========================================

export function getApiBase(): string {
  const configured =
    process.env.NEXT_PUBLIC_AUTH_API_BASE_URL
      ?.trim()
      .replace(/\/$/, '')

  return configured ||
    'http://localhost:5000/api/v1'
}

// Enable only after backend implementation
// and successful integration testing.

export function isUsernameAuthEnabled(): boolean {
  return (
    process.env.NEXT_PUBLIC_USERNAME_AUTH_ENABLED ===
    'true'
  )
}

// =========================================
// 08. AUTHENTICATION ERROR HANDLING
// =========================================

export class AuthApiError extends Error {
  status: number
  code?: string

  constructor(
    message: string,
    status = 400,
    code?: string
  ) {
    super(message)

    this.name = 'AuthApiError'
    this.status = status
    this.code = code
  }
}

// =========================================
// 09. CENTRAL API REQUEST FUNCTION
// =========================================

export async function apiRequest<
  T extends ApiSuccess
>(
  path: string,
  options: {
    method?:
      | 'GET'
      | 'POST'
      | 'PUT'
      | 'PATCH'
      | 'DELETE'

    payload?: object
    signal?: AbortSignal
  } = {}
): Promise<T> {

  const apiBase = getApiBase()

  const method =
    options.method ||
    (options.payload ? 'POST' : 'GET')

  let response: Response

  try {

    response = await fetch(
      `${apiBase}${path}`,
      {
        method,

        credentials: 'include',

        cache: 'no-store',

        signal: options.signal,

        headers: options.payload
          ? {
              'Content-Type': 'application/json'
            }
          : undefined,

        body: options.payload
          ? JSON.stringify(options.payload)
          : undefined,
      }
    )

  } catch (error) {

    if (options.signal?.aborted) {
      throw error
    }

    throw new AuthApiError(
      'Authentication service cannot be reached. Please make sure the backend server is running.',
      503
    )
  }

  const result: unknown =
    await response.json().catch(() => null)

  const body =
    result && typeof result === 'object'
      ? (result as Record<string, unknown>)
      : {}

  if (!response.ok || body.success !== true) {

    const message =
      typeof body.message === 'string' &&
      body.message.length < 250

        ? body.message

        : 'Something went wrong. Please try again.'

    const code =
      typeof body.code === 'string'
        ? body.code
        : undefined

    throw new AuthApiError(
      message,
      response.status,
      code
    )
  }

  return body as T
}

// =========================================
// 10. AUTHENTICATION API METHODS
// =========================================

export const authApi = {

  // =========================================
  // EXISTING EMAIL AND PASSWORD LOGIN
  // Retained during migration
  // =========================================

  login: (input: LoginInput) =>

    apiRequest<AuthResponse>(
      '/auth/login',
      {
        method: 'POST',
        payload: input,
      }
    ),

  // =========================================
  // NEW USERNAME OR MOBILE NUMBER LOGIN
  // Requires backend identifier support
  // =========================================

  async loginWithIdentifier(
    input: IdentifierLoginInput
  ): Promise<AuthResponse> {

    if (!isUsernameAuthEnabled()) {
      throw new AuthApiError(
        'Username and mobile number login are not available yet.',
        503,
        'USERNAME_AUTH_DISABLED'
      )
    }

    return apiRequest<AuthResponse>(
      '/auth/login',
      {
        method: 'POST',

        payload: {
          identifier: input.identifier,
          password: input.password,
          rememberMe: input.rememberMe,
        },
      }
    )
  },

  // =========================================
  // EXISTING REGISTRATION
  // =========================================

  register: (input: RegistrationInput) => {

    if (input.username !== undefined) {
      return authApi.registerWithUsername(
        {
          ...input,
          username: input.username
        }
      )
    }

    return apiRequest<AuthResponse>(
      '/auth/register',
      {
        method: 'POST',
        payload: input,
      }
    )
  },

  // =========================================
  // NEW USERNAME REGISTRATION
  // =========================================

  async registerWithUsername(
    input: UsernameRegistrationInput
  ): Promise<AuthResponse> {

    if (!isUsernameAuthEnabled()) {
      throw new AuthApiError(
        'Username registration is not available yet.',
        503,
        'USERNAME_AUTH_DISABLED'
      )
    }

    const username =
      input.username.trim().toLowerCase()

    if (
      !/^[a-z0-9._]{4,20}$/.test(username) ||
      /^[6-9]\d{9}$/.test(username)
    ) {
      throw new AuthApiError(
        'Please enter a valid username.',
        400,
        'INVALID_USERNAME'
      )
    }

    return apiRequest<AuthResponse>(
      '/auth/register',
      {
        method: 'POST',

        payload: {
          ...input,
          username,
        },
      }
    )
  },

  // =========================================
  // REAL USERNAME AVAILABILITY CHECK
  // No mock or fake availability result
  // =========================================

  async checkUsernameAvailability(
    username: string,
    signal?: AbortSignal
  ): Promise<UsernameAvailabilityResponse> {

    if (!isUsernameAuthEnabled()) {
      throw new AuthApiError(
        'Username availability service is not available yet.',
        503,
        'USERNAME_AUTH_DISABLED'
      )
    }

    const normalizedUsername =
      username.trim().toLowerCase()

    if (
      !/^[a-z0-9._]{4,20}$/.test(normalizedUsername) ||
      /^[6-9]\d{9}$/.test(normalizedUsername)
    ) {
      throw new AuthApiError(
        'Please enter a valid username.',
        400,
        'INVALID_USERNAME'
      )
    }

    const params = new URLSearchParams({
      username: normalizedUsername
    })

    const result =
      await apiRequest<UsernameAvailabilityResponse>(
        `/auth/username/check?${params.toString()}`,
        {
          method: 'GET',
          signal,
        }
      )

    if (
      typeof result.available !== 'boolean' ||
      result.username !== normalizedUsername
    ) {
      throw new AuthApiError(
        'Invalid username availability response.',
        502
      )
    }

    return result
  },

  // =========================================
  // LOGOUT
  // =========================================

  logout: () =>

    apiRequest<ApiSuccess>(
      '/auth/logout',
      {
        method: 'POST',
        payload: {},
      }
    ),

  // =========================================
  // AUTHENTICATED USER SESSION
  // =========================================

  me: () =>

    apiRequest<AuthResponse>(
      '/auth/me',
      {
        method: 'GET',
      }
    ),

  // =========================================
  // EXISTING FORGOT PASSWORD
  // =========================================

  forgotPassword: (email: string) =>

    apiRequest<
      ApiSuccess & {
        retryAfterSeconds?: number
      }
    >(
      '/auth/password/forgot',
      {
        method: 'POST',
        payload: { email },
      }
    ),

  // =========================================
  // VERIFY PASSWORD RESET OTP
  // =========================================

  verifyOtp: (
    email: string,
    otp: string
  ) =>

    apiRequest<ApiSuccess>(
      '/auth/password/verify-otp',
      {
        method: 'POST',
        payload: {
          email,
          otp
        },
      }
    ),

  // =========================================
  // RESET PASSWORD
  // Requires server-issued reset grant
  // =========================================

  resetPassword: (newPassword: string) =>

    apiRequest<ApiSuccess>(
      '/auth/password/reset',
      {
        method: 'POST',
        payload: {
          newPassword
        },
      }
    ),

  // =========================================
  // EXISTING GOOGLE OAUTH AUTHENTICATION
  // =========================================

  async startGoogleAuth(): Promise<string> {

    const response =
      await apiRequest<
        ApiSuccess & {
          authorizationUrl?: string
        }
      >(
        '/auth/oauth/google/start',
        {
          method: 'POST',

          payload: {
            intent: 'sign_in'
          },
        }
      )

    if (!response.authorizationUrl) {
      throw new AuthApiError(
        'Google authentication is not configured.'
      )
    }

    let url: URL

    try {

      url = new URL(
        response.authorizationUrl
      )

    } catch {

      throw new AuthApiError(
        'Authentication provider returned an invalid URL.'
      )
    }

    // Allow only official Google authentication URLs.

    if (
      url.protocol !== 'https:' ||
      url.hostname !== 'accounts.google.com' ||
      url.username ||
      url.password ||
      (url.port && url.port !== '443')
    ) {
      throw new AuthApiError(
        'Authentication provider returned an unsafe URL.'
      )
    }

    return url.toString()
  },

  // =========================================
  // EXISTING PASSWORDLESS EMAIL LOGIN
  // =========================================

  sendLoginOtp: (email: string) =>

    apiRequest<
      ApiSuccess & {
        retryAfterSeconds?: number
      }
    >(
      '/auth/email/send-otp',
      {
        method: 'POST',
        payload: { email },
      }
    ),

  // =========================================
  // VERIFY EMAIL LOGIN OTP
  // =========================================

  verifyLoginOtp: (
    email: string,
    otp: string
  ) =>

    apiRequest<AuthResponse>(
      '/auth/email/verify-otp',
      {
        method: 'POST',

        payload: {
          email,
          otp
        },
      }
    ),
}