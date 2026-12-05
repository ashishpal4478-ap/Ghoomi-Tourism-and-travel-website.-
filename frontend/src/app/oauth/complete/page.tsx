'use client'

import { useEffect } from 'react'

export default function OAuthCompletePage() {
  useEffect(() => {
    const params = new URLSearchParams(
      window.location.search
    )

    const success =
      params.get('status') === 'success'

    if (window.opener) {
      window.opener.postMessage(
        {
          type: 'GHOOMI_GOOGLE_AUTH',
          success,
        },
        window.location.origin
      )
    }
  }, [])

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="text-center">
        <h1 className="text-xl font-semibold">
          Authentication complete
        </h1>

        <p className="mt-2 text-sm text-gray-500">
          You can close this window if it does not
          close automatically.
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