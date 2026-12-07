'use client'

import { useEffect, useRef, type Dispatch, type SetStateAction } from 'react'
import { useRouter } from 'next/navigation'
import { useToast } from '@/components/ghoomi/toast-provider'
import { authApi, getPostLoginRoute } from '@/services/auth-api'

type Options = {
  active: boolean
  pending: boolean
  setPending: Dispatch<SetStateAction<boolean>>
  setError: Dispatch<SetStateAction<string | null>>
  setStatus: Dispatch<SetStateAction<string | null>>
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
  }, [active, setPending])

  useEffect(() => {
    return () => {
      googleCleanup.current?.()
    }
  }, [])

  const handleGoogle = async () => {
    if (pending) return

    setPending(true)
    setError(null)
    setStatus(null)

    const width = 500
    const height = 620
    const left = window.screenX + (window.outerWidth - width) / 2
    const top = window.screenY + (window.outerHeight - height) / 2

    const popup = window.open(
      'about:blank',
      'ghoomi_google_oauth',
      `popup=yes,width=${width},height=${height},left=${left},top=${top}`
    )

    // Seamless fallback to redirect flow if popup is blocked by browser settings.
    if (!popup || popup.closed || typeof popup.closed === 'undefined') {
      try {
        await authApi.startGoogleAuth()
      } catch (e) {
        const msg = e instanceof Error ? e.message : 'Google authentication is unavailable.'
        setError(msg)
        showToast({ type: 'error', title: 'Google Sign-In', message: msg })
        setPending(false)
      }
      return
    }

    let finished = false
    let disposed = false
    let timer: number | undefined
    let timeout: number | undefined

    const cleanup = () => {
      disposed = true
      if (timer !== undefined) window.clearInterval(timer)
      if (timeout !== undefined) window.clearTimeout(timeout)
      window.removeEventListener('message', handleMessage)
      googleCleanup.current = null
    }

    googleCleanup.current = cleanup

    const fail = (message: string) => {
      if (finished || disposed) return
      finished = true
      try {
        popup.close()
      } catch {
        // Ignore cross-origin close restrictions
      }
      cleanup()
      setPending(false)
      setError(message)
      showToast({ type: 'error', title: 'Google Sign-In', message })
    }

    const handleMessage = async (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return
      if (event.source !== popup) return
      if (event.data?.type !== 'GHOOMI_GOOGLE_AUTH') return
      if (finished || disposed) return

      if (event.data.success !== true) {
        const msg =
          typeof event.data.message === 'string' && event.data.message.trim()
            ? event.data.message.trim()
            : 'Google authentication was not completed.'
        fail(msg)
        return
      }

      finished = true
      if (timer !== undefined) window.clearInterval(timer)
      if (timeout !== undefined) window.clearTimeout(timeout)

      try {
        const res = await authApi.me()
        if (disposed) return
        const okMsg = 'Successfully signed in with Google!'
        setStatus(okMsg)
        showToast({ type: 'success', title: 'Welcome back', message: okMsg })
        router.push(getPostLoginRoute(res.user?.role))
      } catch {
        if (disposed) return
        const msg = 'Unable to verify Google sign-in session. Please try again.'
        setStatus(null)
        setError(msg)
        showToast({ type: 'error', title: 'Google Sign-In', message: msg })
      } finally {
        try {
          popup.close()
        } catch {
          // Ignore
        }
        cleanup()
        if (!disposed) {
          setPending(false)
        }
      }
    }

    window.addEventListener('message', handleMessage)

    timer = window.setInterval(() => {
      if (popup.closed && !finished) {
        fail('Google sign-in was cancelled.')
      }
    }, 500)

    timeout = window.setTimeout(() => {
      fail('Google sign-in timed out. Please try again.')
    }, 300000)

    try {
      const authorizationUrl = await authApi.startGoogleAuth({ mode: 'popup', redirect: false })
      if (finished || disposed) return
      if (!authorizationUrl) {
        fail('Google authentication is unavailable.')
        return
      }
      if (popup.closed) {
        fail('Google sign-in was cancelled.')
        return
      }
      popup.location.href = authorizationUrl
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Google authentication is unavailable.')
    }
  }

  return handleGoogle
}
