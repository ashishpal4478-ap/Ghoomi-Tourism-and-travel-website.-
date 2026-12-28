import { authApi } from '@/services/auth-api'

export const LOGOUT_REDIRECT = '/'

let logoutRequest: Promise<void> | null = null

export function signOut(): Promise<void> {
    if (logoutRequest) {
        return logoutRequest
    }

    logoutRequest = (async () => {
        try {
            await authApi.logout()
        } finally {
            logoutRequest = null
        }
    })()

    return logoutRequest
}