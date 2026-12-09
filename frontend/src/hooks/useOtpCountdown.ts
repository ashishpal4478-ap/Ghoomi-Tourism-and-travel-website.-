'use client'

import { useEffect, useState } from 'react'

export function useOtpCountdown(initialSeconds = 0) {
  const [countdown, setCountdown] = useState(initialSeconds)

  useEffect(() => {
    if (countdown <= 0) return
    const timer = window.setTimeout(() => {
      setCountdown((prev) => Math.max(0, prev - 1))
    }, 1000)
    return () => window.clearTimeout(timer)
  }, [countdown])

  return [countdown, setCountdown] as const
}
