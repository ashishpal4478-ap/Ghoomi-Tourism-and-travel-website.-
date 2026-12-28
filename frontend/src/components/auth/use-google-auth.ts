'use client'

import { useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { useToast } from '@/components/ghoomi/toast-provider'
import { authApi } from '@/services/auth-api'
import { resolveAuthDestination } from '@/lib/auth-navigation'

type Options = {
    active: boolean
    pending: boolean
    setPending: (value: boolean) => void
    setError: (value: string | null) => void
    setStatus: (value: string | null) => void
}

export function useGoogleAuth({ active, pending, setPending, setError, setStatus }: Options) {
    const router = useRouter()
    const { showToast } = useToast()
    const googleCleanup = useRef<(() => void) | null>(null)

    useEffect(() => {
        if (!active && googleCleanup.current) {
            googleCleanup.current()
            setPending(false)
        }
        return () => {
            if (googleCleanup.current) {
                googleCleanup.current()
                setPending(false)
            }
        }
    }, [active, setPending])

    const handleGoogle = async () => {
        if (!active || pending || googleCleanup.current) return

        setPending(true)
        setError(null)
        setStatus(null)

        const width = 500
        const height = 650

        const left =
            window.screenX + (window.outerWidth - width) / 2

        const top =
            window.screenY + (window.outerHeight - height) / 2

        // Open popup directly from the user's click.
        // This reduces browser popup blocking.

        const popup = window.open(
            '',
            'ghoomi-google-auth',
            `popup=yes,width=${width},height=${height},left=${left},top=${top}`
        )

        if (!popup) {
            setPending(false)

            const message =
                'Please allow popups to continue with Google.'

            setError(message)

            showToast({
                type: 'error',
                title: 'Google Sign-In',
                message
            })

            return
        }

        let timer: number | undefined
        let timeout: number | undefined
        let finished = false
        let disposed = false

        // Remove popup event listeners and timers.

        const cleanup = () => {
            window.removeEventListener('message', handleMessage)

            if (timer !== undefined) {
                window.clearInterval(timer)
            }

            if (timeout !== undefined) {
                window.clearTimeout(timeout)
            }

            googleCleanup.current = null
        }

        const dispose = () => {
            disposed = true
            finished = true
            popup.close()
            cleanup()
        }

        googleCleanup.current = dispose

        // Handle Google authentication failure.

        const fail = (message: string) => {
            if (finished || disposed) return

            finished = true

            popup.close()
            cleanup()

            setPending(false)
            setError(message)

            showToast({
                type: 'error',
                title: 'Google Sign-In',
                message
            })
        }

        // Receive the authentication completion signal.

        const handleMessage = async (event: MessageEvent) => {
            if (event.origin !== window.location.origin) return
            if (event.source !== popup) return
            if (event.data?.type !== 'GHOOMI_GOOGLE_AUTH') return
            if (finished || disposed) return

            if (event.data.success !== true) {
                fail('Google authentication was unsuccessful.')
                return
            }

            finished = true
            if (timer !== undefined) window.clearInterval(timer)
            if (timeout !== undefined) window.clearTimeout(timeout)

            try {
                // Verify the real backend authentication session
                // and determine the destination using the verified role.

                const { destination } = await resolveAuthDestination()

                if (disposed) return

                setStatus('Google login successful.')

                showToast({
                    type: 'success',
                    title: 'Welcome back',
                    message: 'Google login successful.'
                })

                // Redirect according to the authenticated account role.
                router.replace(destination)

            } catch {
                if (disposed) return

                const message =
                    'Unable to verify your login session.'

                setError(message)

                showToast({
                    type: 'error',
                    title: 'Google Sign-In',
                    message
                })

            } finally {
                popup.close()
                cleanup()

                if (!disposed) {
                    setPending(false)
                }
            }
        }

        window.addEventListener('message', handleMessage)

        // Detect popup cancellation.

        timer = window.setInterval(() => {
            if (popup.closed && !finished) {
                fail('Google sign-in was cancelled.')
            }
        }, 500)

        // Authentication timeout: 5 minutes.

        timeout = window.setTimeout(() => {
            fail('Google sign-in timed out. Please try again.')
        }, 300000)

        try {
            const authorizationUrl =
                await authApi.startGoogleAuth()

            if (finished || disposed) return

            if (popup.closed) {
                fail('Google sign-in was cancelled.')
                return
            }

            // Open the official Google authentication interface.

            popup.location.href = authorizationUrl

        } catch (e) {
            fail(
                e instanceof Error
                    ? e.message
                    : 'Google authentication is unavailable.'
            )
        }
    }

    return handleGoogle
}

