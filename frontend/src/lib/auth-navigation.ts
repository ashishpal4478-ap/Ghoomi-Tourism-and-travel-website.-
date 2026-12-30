import { authApi, getPostLoginRoute, type AuthUser } from '@/services/auth-api'

export const AUTH_ROUTES = {
  login: '/login',
  dashboard: '/dashboard',
  profile: '/profile',
  admin: '/admin',
} as const

export function getMissingProfileFields(user: AuthUser): string[] {
  const missingFields: string[] = []

  if (!user.name?.trim()) {
    missingFields.push('name')
  }

  if (!user.username?.trim()) {
    missingFields.push('username')
  }

  if (!user.phone?.trim()) {
    missingFields.push('phone')
  }

  return missingFields
}

export function isProfileComplete(user: AuthUser): boolean {
  return getMissingProfileFields(user).length === 0
}

export function getAuthDestination(user: AuthUser): string {
  if (!user || user.isActive !== true) {
    throw new Error('Your account is unavailable.')
  }

  switch (user.role) {
    case 'USER':
    case 'PARTNER_APPLICANT':
    case 'ADMIN':
      return getPostLoginRoute(user.role)
    default:
      throw new Error('Unable to verify your account role.')
  }
}

export async function resolveAuthDestination() {
  const response = await authApi.me({ bypassCache: true })
  const user = response.user
  const destination = getAuthDestination(user)

  return {
    user,
    destination,
    profileComplete: isProfileComplete(user),
    missingFields: getMissingProfileFields(user),
  }
}
