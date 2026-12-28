import { authApi, type AuthUser } from '@/services/auth-api'

// =========================================
// GHOOMI AUTHENTICATION DESTINATIONS
// =========================================

export const AUTH_ROUTES = {
    login: '/login',
    dashboard: '/dashboard',
    profile: '/profile',
} as const

// =========================================
// CHECK PROFILE COMPLETION
// =========================================

export function getMissingProfileFields(user: AuthUser) {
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

// =========================================
// ROLE-BASED NAVIGATION
// =========================================

export function getAuthDestination(user: AuthUser): string {
    if (!user || user.isActive !== true) {
        throw new Error('Your account is unavailable.')
    }

    switch (user.role) {
        case 'USER':
            return AUTH_ROUTES.dashboard

        case 'PARTNER_APPLICANT':
            // Existing profile page until the partner portal is ready.
            return AUTH_ROUTES.profile

        case 'ADMIN':
            // Admin dashboard route has not been confirmed.
            // Do not redirect to an invented route.
            return AUTH_ROUTES.profile

        default:
            throw new Error('Unable to verify your account role.')
    }
}

// =========================================
// VERIFY BACKEND SESSION
// =========================================

export async function resolveAuthDestination() {
    const response = await authApi.me()

    const user = response.user

    const destination = getAuthDestination(user)

    return {
        user,
        destination,
        profileComplete: isProfileComplete(user),
        missingFields: getMissingProfileFields(user),
    }
}