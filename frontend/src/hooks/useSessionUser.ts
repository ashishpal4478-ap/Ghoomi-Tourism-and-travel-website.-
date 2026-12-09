'use client'

import { useEffect, useState } from 'react'
import { authApi, type AuthUser } from '@/services/auth-api'

export function useSessionUser(refreshKey?: string) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    authApi
      .me({ bypassCache: Boolean(refreshKey) })
      .then((res) => {
        if (active) setUser(res.user)
      })
      .catch(() => {
        if (active) setUser(null)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [refreshKey])

  return { user, setUser, loading }
}
