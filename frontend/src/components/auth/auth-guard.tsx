'use client'

import {
    useEffect,
    useState,
    type ReactNode,
} from 'react'

import { useRouter } from 'next/navigation'
import { Loader2, ShieldAlert, RefreshCw } from 'lucide-react'

import {
    authApi,
    AuthApiError,
    type AuthUser,
} from '@/services/auth-api'

type AuthGuardProps = {
    children: ReactNode
    allowedRoles?: AuthUser['role'][]
}

type SessionState =
    | 'loading'
    | 'authorized'
    | 'error'

export function AuthGuard({
    children,
    allowedRoles,
}: AuthGuardProps) {
    const router = useRouter()

    const [state, setState] =
        useState<SessionState>('loading')

    const [error, setError] = useState('')
    const [retry, setRetry] = useState(0)

    const roleKey = allowedRoles?.join(',') || ''

    useEffect(() => {
        let active = true

        const verifySession = async () => {
            setState('loading')
            setError('')

            try {
                const { user } = await authApi.me()

                if (!active) return

                if (!user || user.isActive !== true) {
                    setError('Your account is not active.')
                    setState('error')
                    return
                }

                const roles = roleKey
                    ? roleKey.split(',')
                    : []

                if (
                    roles.length > 0 &&
                    !roles.includes(user.role)
                ) {
                    setError(
                        'You do not have permission to access this page.'
                    )

                    setState('error')
                    return
                }

                setState('authorized')
            } catch (err) {
                if (!active) return

                if (
                    err instanceof AuthApiError &&
                    err.status === 401
                ) {
                    router.replace('/login')
                    return
                }

                setError(
                    err instanceof Error
                        ? err.message
                        : 'Unable to verify your session.'
                )

                setState('error')
            }
        }

        void verifySession()

        return () => {
            active = false
        }
    }, [router, retry, roleKey])

    if (state === 'loading') {
        return (
            <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background px-6">

                <Loader2
                    aria-hidden="true"
                    className="size-8 animate-spin text-primary"
                />

                <h2 className="font-display text-lg font-semibold text-foreground">
                    Checking your session...
                </h2>

                <p className="text-sm text-muted-foreground">
                    Please wait while we verify your account.
                </p>

            </div>
        )
    }

    if (state === 'error') {
        return (
            <div className="flex min-h-dvh items-center justify-center bg-background px-6">

                <div className="w-full max-w-md rounded-2xl border border-border bg-card p-8 text-center shadow-sm">

                    <ShieldAlert
                        aria-hidden="true"
                        className="mx-auto mb-4 size-10 text-primary"
                    />

                    <h2 className="font-display text-xl font-bold text-foreground">
                        Access unavailable
                    </h2>

                    <p
                        role="alert"
                        className="mt-3 text-sm text-muted-foreground"
                    >
                        {error}
                    </p>

                    <button
                        type="button"
                        onClick={() => setRetry(value => value + 1)}
                        className="mt-6 inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-primary text-sm font-semibold text-primary-foreground"
                    >
                        <RefreshCw size={16} />
                        Try Again
                    </button>

                    <button
                        type="button"
                        onClick={() => router.replace('/')}
                        className="mt-3 h-11 w-full rounded-full border border-border text-sm font-semibold text-foreground"
                    >
                        Back to Home
                    </button>

                </div>

            </div>
        )
    }

    return <>{children}</>
}