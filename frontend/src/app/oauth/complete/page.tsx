'use client'

import { useEffect, useState } from 'react'

export default function OAuthCompletePage() {
  const [status, setStatus] = useState<'pending' | 'success' | 'error'>('pending')
  const [message, setMessage] = useState('')

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const success = params.get('status') === 'success'
    const rawMessage = params.get('message') || ''
    let decodedMessage = rawMessage
    if (rawMessage) {
      try {
        decodedMessage = decodeURIComponent(rawMessage)
      } catch {
        decodedMessage = rawMessage
      }
    }

    setStatus(success ? 'success' : 'error')
    setMessage(decodedMessage)

    if (window.opener) {
      window.opener.postMessage(
        {
          type: 'GHOOMI_GOOGLE_AUTH',
          success,
          ...(decodedMessage ? { message: decodedMessage } : {}),
        },
        window.location.origin
      )
    }
  }, [])

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="max-w-sm text-center">
        <h1 className="text-xl font-semibold">
          {status === 'error' ? 'Authentication failed' : 'Authentication complete'}
        </h1>

        <p className="mt-2 text-sm text-gray-500">
          {status === 'error'
            ? message || 'Unable to complete Google sign-in. You can close this window and try again.'
            : 'You can close this window if it does not close automatically.'}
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
