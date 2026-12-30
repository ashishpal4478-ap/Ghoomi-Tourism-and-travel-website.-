'use client'

import type { Dispatch, SetStateAction } from 'react'
import { useToast } from '@/components/ghoomi/toast-provider'
import { authApi } from '@/services/auth-api'

type Options = {
  active: boolean
  pending: boolean
  setPending: Dispatch<SetStateAction<boolean>>
  setError: Dispatch<SetStateAction<string | null>>
  setStatus: Dispatch<SetStateAction<string | null>>
}

export function useGoogleAuth({ pending, setPending, setError, setStatus }: Options) {
  const { showToast } = useToast()

  const handleGoogle = async () => {
    if (pending) return

    setPending(true)
    setError(null)
    setStatus(null)

    try {
      // Use the same-tab OAuth redirect flow cleanly so browser COOP policies
      // never sever popup opener references or emit false cancellations.
      await authApi.startGoogleAuth()
    } catch (e) {
      const msg = e instanceof Error
        ? e.message
        : 'Google authentication is unavailable.'

      setError(msg)
      showToast({ type: 'error', title: 'Google Sign-In', message: msg })
      setPending(false)
    }
  }

  return handleGoogle
}
