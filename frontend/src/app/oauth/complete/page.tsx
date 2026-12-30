'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'

export default function OAuthCompletePage() {
  const router = useRouter()
  const [status, setStatus] = useState<'pending' | 'success' | 'mfa_required' | 'error'>('pending')
  const [message, setMessage] = useState('')

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const rawStatus = params.get('status')
    const resolvedStatus =
      rawStatus === 'success' ? 'success' : rawStatus === 'mfa_required' ? 'mfa_required' : 'error'
    const rawMessage = params.get('message') || ''
    let decodedMessage = rawMessage
    if (rawMessage) {
      try {
        decodedMessage = decodeURIComponent(rawMessage)
      } catch {
        decodedMessage = rawMessage
      }
    }

    setStatus(resolvedStatus)
    setMessage(decodedMessage)

    if (window.opener) {
      window.opener.postMessage(
        {
          type: 'GHOOMI_GOOGLE_AUTH',
          success: resolvedStatus === 'success',
          status: resolvedStatus,
          ...(decodedMessage ? { message: decodedMessage } : {}),
        },
        window.location.origin
      )
      return
    }

    // Fallback when COOP or direct navigation severed window.opener
    const fallbackUrl = new URL('/login', window.location.origin)
    fallbackUrl.searchParams.set('oauth', resolvedStatus)
    if (decodedMessage && resolvedStatus !== 'success') {
      fallbackUrl.searchParams.set('message', decodedMessage)
    }
    router.replace(fallbackUrl.pathname + fallbackUrl.search)
  }, [router])

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="max-w-sm text-center">
        <h1 className="text-xl font-semibold">
          {status === 'error' ? 'Authentication failed' : 'Authentication complete'}
        </h1>

        <p className="mt-2 text-sm text-gray-500">
          {status === 'error'
            ? message || 'Unable to complete Google sign-in. You can close this window and try again.'
            : 'Completing your sign-in session...'}
        </p>

        <button
          type="button"
          className="mt-4 rounded-lg bg-primary px-5 py-2 text-white"
          onClick={() => window.close()}
        >
          Close window
        </button>
      </div>
    </main>
  )
}
