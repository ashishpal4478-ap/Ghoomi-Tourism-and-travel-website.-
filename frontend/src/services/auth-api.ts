/**
 * Real backend API integration for GHOOMI authentication.
 * Uses HTTP-only session cookies (`credentials: 'include'`) managed by the backend.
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
  email: string
  phone: string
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

export type AuthResponse = ApiSuccess & { user: AuthUser }

export type RegistrationInput = {
  name: string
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

export type LoginInput = { email: string; password: string; rememberMe: boolean }

export function getApiBase(): string {
  const configured = process.env.NEXT_PUBLIC_AUTH_API_BASE_URL?.trim().replace(/\/$/, '')
  return configured || 'http://localhost:5000/api/v1'
}

export class AuthApiError extends Error {
  status: number
  constructor(message: string, status = 400) {
    super(message)
    this.status = status
  }
}

export async function apiRequest<T extends ApiSuccess>(
  path: string,
  options: { method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'; payload?: object } = {}
): Promise<T> {
  const apiBase = getApiBase()
  const method = options.method || (options.payload ? 'POST' : 'GET')

  let response: Response
  try {
    response = await fetch(`${apiBase}${path}`, {
      method,
      credentials: 'include',
      cache: 'no-store',
      headers: options.payload ? { 'Content-Type': 'application/json' } : undefined,
      body: options.payload ? JSON.stringify(options.payload) : undefined,
    })
  } catch {
    throw new AuthApiError('Authentication service cannot be reached. Please make sure the backend server is running.', 503)
  }

  const result: unknown = await response.json().catch(() => null)
  const body = result && typeof result === 'object' ? (result as Record<string, unknown>) : {}

  if (!response.ok || body.success !== true) {
    const message =
      typeof body.message === 'string' && body.message.length < 250
        ? body.message
        : 'Something went wrong. Please try again.'
    throw new AuthApiError(message, response.status)
  }

  return body as T
}

export const authApi = {
  login: (input: LoginInput) => apiRequest<AuthResponse>('/auth/login', { method: 'POST', payload: input }),
  register: (input: RegistrationInput) => apiRequest<AuthResponse>('/auth/register', { method: 'POST', payload: input }),
  logout: () => apiRequest<ApiSuccess>('/auth/logout', { method: 'POST', payload: {} }),
  me: () => apiRequest<AuthResponse>('/auth/me', { method: 'GET' }),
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
  async startGoogleAuth(): Promise<void> {
    const response = await apiRequest<ApiSuccess & { authorizationUrl?: string }>('/auth/oauth/google/start', {
      method: 'POST',
      payload: { intent: 'sign_in' },
    })
    if (!response.authorizationUrl) throw new AuthApiError('Google authentication is not configured.')
    let url: URL
    try {
      url = new URL(response.authorizationUrl)
    } catch {
      throw new AuthApiError('Authentication provider returned an invalid URL.')
    }
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && url.hostname === 'localhost')) {
      throw new AuthApiError('Authentication provider returned an unsafe URL.')
    }
    window.location.assign(url.toString())
  },
}
