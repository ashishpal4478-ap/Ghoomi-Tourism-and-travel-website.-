/**
 * Consolidated backend API integration for GHOOMI authentication.
 *
 * Security model:
 * - Session cookie (`ghoomi_session`) and reset grant (`ghoomi_reset_grant`)
 *   are HttpOnly cookies managed by the Node.js/Express backend (`credentials: 'include'`).
 * - Never store auth tokens in localStorage.
 * - If an `XSRF-TOKEN` cookie is issued by the server, mutating requests
 *   automatically forward it via the `X-XSRF-TOKEN` header.
 */
export type ApiSuccess = { success: true; message?: string }

export type UserPreferences = {
  preferredCity: string
  travelStyle: 'relaxed' | 'balanced' | 'adventure' | 'luxury' | 'budget'
  currency: string
  emergencyContactName: string
  emergencyContactPhone: string
}

export type AuthUser = {
  id: string
  name: string
  username?: string
  email: string
  phone: string
  phoneVerified?: boolean
  emailVerified?: boolean
  mfaEnabled?: boolean
  authProviders?: string[]
  verificationStatus?: 'VERIFIED' | 'PENDING_EMAIL'
  accountType: 'traveller' | 'partner_application'
  role: 'USER' | 'PARTNER_APPLICANT' | 'ADMIN'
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

export type LoginChallengeResponse = ApiSuccess & {
  user?: AuthUser
  mfaRequired?: boolean
}

export type MfaStatusResponse = ApiSuccess & {
  mfaEnabled: boolean
  enrolledAt: string | null
  recoveryCodesRemaining: number
}

export type MfaSetupResponse = ApiSuccess & {
  secret: string
  otpauthUri: string
  expiresInSeconds: number
}

export type MfaEnableResponse = ApiSuccess & {
  mfaEnabled: boolean
  recoveryCodes: string[]
  user: AuthUser
}

export type MfaVerifyResponse = ApiSuccess & {
  user: AuthUser
  usedRecoveryCode?: boolean
  recoveryCodesRemaining?: number
}

export type RegisterResponse = ApiSuccess & {
  user: AuthUser
  requiresVerification?: boolean
  retryAfterSeconds?: number
}

export type UsernameAvailabilityResponse = ApiSuccess & {
  username: string
  available: boolean
}

export type RegistrationInput = {
  name: string
  username?: string
  email: string
  phone: string
  password: string
  accountType: 'traveller' | 'partner_application'
  businessCategories?: string[]
  businessDetails?: {
    businessName: string
    businessType: string
    city: string
  }
}

export type LoginInput =
  | { identifier: string; password: string; rememberMe: boolean }
  | { email: string; password: string; rememberMe: boolean }

export function getPostLoginRoute(role?: AuthUser['role']): '/dashboard' | '/profile' {
  return role === 'USER' ? '/dashboard' : '/profile'
}

export function getApiBase(): string {
  const configured = process.env.NEXT_PUBLIC_AUTH_API_BASE_URL?.trim().replace(/\/$/, '')
  return configured || 'http://localhost:5000/api/v1'
}

export class AuthApiError extends Error {
  status: number
  code?: string
  constructor(message: string, status = 400, code?: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

function getCsrfToken(): string {
  if (typeof document === 'undefined') return ''
  const match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]*)/)
  return match ? decodeURIComponent(match[1]) : ''
}

let pendingCsrfFetch: Promise<string> | null = null

async function ensureCsrfToken(apiBase: string): Promise<string> {
  const existing = getCsrfToken()
  if (existing) return existing
  if (typeof window === 'undefined') return ''
  if (!pendingCsrfFetch) {
    pendingCsrfFetch = fetch(`${apiBase}/auth/csrf`, {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
    })
      .then(() => getCsrfToken())
      .catch(() => '')
      .finally(() => {
        pendingCsrfFetch = null
      })
  }
  return pendingCsrfFetch
}

export function clearTransientAuthStorage(): void {
  if (typeof window === 'undefined') return
  try {
    sessionStorage.removeItem('ghoomi-signup-email')
    sessionStorage.removeItem('ghoomi-signup-resend-until')
    sessionStorage.removeItem('ghoomi-reset-email')
  } catch {
    // Ignore storage access errors in restricted browsing modes
  }
}

export async function apiRequest<T extends ApiSuccess>(
  path: string,
  options: { method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'; payload?: object; signal?: AbortSignal } = {}
): Promise<T> {
  const apiBase = getApiBase()
  const method = options.method || (options.payload ? 'POST' : 'GET')
  const csrfToken = method !== 'GET' ? await ensureCsrfToken(apiBase) : ''

  const headers: Record<string, string> = {}
  if (options.payload) headers['Content-Type'] = 'application/json'
  if (csrfToken) headers['X-XSRF-TOKEN'] = csrfToken

  let response: Response
  try {
    response = await fetch(`${apiBase}${path}`, {
      method,
      credentials: 'include',
      cache: 'no-store',
      signal: options.signal,
      headers: Object.keys(headers).length > 0 ? headers : undefined,
      body: options.payload ? JSON.stringify(options.payload) : undefined,
    })
  } catch (error) {
    if (options.signal?.aborted) {
      throw error
    }
    throw new AuthApiError(
      'Authentication service cannot be reached. Please make sure the backend server is running.',
      503
    )
  }

  const result: unknown = await response.json().catch(() => null)
  const body = result && typeof result === 'object' ? (result as Record<string, unknown>) : {}

  if (!response.ok || body.success !== true) {
    const message =
      typeof body.message === 'string' && body.message.length < 250
        ? body.message
        : 'Something went wrong. Please try again.'
    const code = typeof body.code === 'string' ? body.code : undefined
    throw new AuthApiError(message, response.status, code)
  }

  return body as T
}

const SESSION_DEDUPE_TTL_MS = 2000
let inFlightMePromise: Promise<AuthResponse> | null = null
let cachedMeResult: { data: AuthResponse; expiresAt: number } | null = null

export function invalidateSessionCache() {
  inFlightMePromise = null
  cachedMeResult = null
}

export const authApi = {
  initCsrf: () => apiRequest<ApiSuccess>('/auth/csrf', { method: 'GET' }),
  login: async (input: LoginInput) => {
    invalidateSessionCache()
    const res = await apiRequest<LoginChallengeResponse>('/auth/login', { method: 'POST', payload: input })
    clearTransientAuthStorage()
    return res
  },
  register: (input: RegistrationInput) => apiRequest<RegisterResponse>('/auth/register', { method: 'POST', payload: input }),
  checkUsernameAvailability: (username: string, signal?: AbortSignal) => {
    const params = new URLSearchParams({ username: username.trim().toLowerCase() })
    return apiRequest<UsernameAvailabilityResponse>(`/auth/username/check?${params.toString()}`, {
      method: 'GET',
      signal,
    })
  },
  verifySignupOtp: (email: string, otp: string) => {
    invalidateSessionCache()
    return apiRequest<AuthResponse>('/auth/signup/verify-otp', {
      method: 'POST',
      payload: { email, otp },
    })
  },
  resendSignupOtp: (email: string) =>
    apiRequest<ApiSuccess & { retryAfterSeconds?: number }>('/auth/signup/resend-otp', {
      method: 'POST',
      payload: { email },
    }),
  sendLoginOtp: (email: string) =>
    apiRequest<ApiSuccess & { retryAfterSeconds?: number }>('/auth/email/send-otp', {
      method: 'POST',
      payload: { email },
    }),
  verifyLoginOtp: (email: string, otp: string) => {
    invalidateSessionCache()
    return apiRequest<LoginChallengeResponse>('/auth/email/verify-otp', {
      method: 'POST',
      payload: { email, otp },
    })
  },
  sendMobileOtp: (phone: string) =>
    apiRequest<ApiSuccess & { retryAfterSeconds?: number }>('/auth/mobile/send-otp', {
      method: 'POST',
      payload: { phone },
    }),
  verifyMobileOtp: (phone: string, otp: string) => {
    invalidateSessionCache()
    return apiRequest<LoginChallengeResponse>('/auth/mobile/verify-otp', {
      method: 'POST',
      payload: { phone, otp },
    })
  },
  getMfaStatus: () => apiRequest<MfaStatusResponse>('/auth/mfa/status', { method: 'GET' }),
  setupMfa: () => apiRequest<MfaSetupResponse>('/auth/mfa/setup', { method: 'POST', payload: {} }),
  enableMfa: async (totpCode: string) => {
    invalidateSessionCache()
    return apiRequest<MfaEnableResponse>('/auth/mfa/enable', {
      method: 'POST',
      payload: { totpCode },
    })
  },
  verifyMfaChallenge: async (code: string) => {
    invalidateSessionCache()
    const res = await apiRequest<MfaVerifyResponse>('/auth/mfa/verify', {
      method: 'POST',
      payload: { code },
    })
    clearTransientAuthStorage()
    return res
  },
  regenerateRecoveryCodes: (code: string) =>
    apiRequest<ApiSuccess & { recoveryCodes: string[] }>('/auth/mfa/recovery', {
      method: 'POST',
      payload: { code },
    }),
  disableMfa: async (input: { password?: string; code: string }) => {
    invalidateSessionCache()
    return apiRequest<ApiSuccess & { mfaEnabled: boolean; user: AuthUser }>('/auth/mfa/disable', {
      method: 'POST',
      payload: input,
    })
  },
  logout: async () => {
    invalidateSessionCache()
    clearTransientAuthStorage()
    return apiRequest<ApiSuccess>('/auth/logout', { method: 'POST', payload: {} })
  },
  me: (optionsOrSignal?: AbortSignal | { bypassCache?: boolean; signal?: AbortSignal }) => {
    const isSignal =
      Boolean(optionsOrSignal && typeof optionsOrSignal === 'object' && 'aborted' in optionsOrSignal)
    const optsObj =
      optionsOrSignal && typeof optionsOrSignal === 'object' && !('aborted' in optionsOrSignal)
        ? optionsOrSignal
        : undefined
    const signal =
      optionsOrSignal && typeof optionsOrSignal === 'object' && 'aborted' in optionsOrSignal
        ? optionsOrSignal
        : optsObj?.signal
    const bypass = isSignal ? true : Boolean(optsObj?.bypassCache || signal)
    if (!bypass && cachedMeResult && Date.now() < cachedMeResult.expiresAt) {
      return Promise.resolve(cachedMeResult.data)
    }
    if (!bypass && inFlightMePromise) {
      return inFlightMePromise
    }
    const reqPromise = apiRequest<AuthResponse>('/auth/me', { method: 'GET', signal })
      .then((res) => {
        cachedMeResult = { data: res, expiresAt: Date.now() + SESSION_DEDUPE_TTL_MS }
        return res
      })
      .finally(() => {
        if (inFlightMePromise === reqPromise) {
          inFlightMePromise = null
        }
      })
    if (!signal) {
      inFlightMePromise = reqPromise
    }
    return reqPromise
  },
  forgotPassword: (email: string) =>
    apiRequest<ApiSuccess & { retryAfterSeconds?: number }>('/auth/password/forgot', {
      method: 'POST',
      payload: { email },
    }),
  verifyOtp: (email: string, otp: string) =>
    apiRequest<ApiSuccess>('/auth/password/verify-otp', {
      method: 'POST',
      payload: { email, otp },
    }),
  /** Requires a short-lived server-issued reset grant in an HttpOnly cookie. */
  resetPassword: (newPassword: string) =>
    apiRequest<ApiSuccess>('/auth/password/reset', {
      method: 'POST',
      payload: { newPassword },
    }),
  async startGoogleAuth(options: { mode?: 'redirect' | 'popup'; redirect?: boolean } = {}): Promise<string | void> {
    const mode = options.mode === 'popup' ? 'popup' : 'redirect'
    const response = await apiRequest<ApiSuccess & { authorizationUrl?: string }>('/auth/oauth/google/start', {
      method: 'POST',
      payload: { intent: 'sign_in', mode },
    })
    if (!response.authorizationUrl) throw new AuthApiError('Google authentication is not configured.')
    let url: URL
    try {
      url = new URL(response.authorizationUrl)
    } catch {
      throw new AuthApiError('Authentication provider returned an invalid URL.')
    }
    if (
      !(url.protocol === 'https:' && url.hostname === 'accounts.google.com') &&
      !(url.protocol === 'http:' && url.hostname === 'localhost')
    ) {
      throw new AuthApiError('Authentication provider returned an unsafe URL.')
    }
    if (options.redirect === false) {
      return url.toString()
    }
    window.location.assign(url.toString())
  },
}
