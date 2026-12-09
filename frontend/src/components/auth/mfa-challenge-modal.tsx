'use client'

import { KeyRound, Loader2, ShieldCheck, X } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { authApi, type AuthUser } from '@/services/auth-api'

type MfaChallengeModalProps = {
  onClose: () => void
  onSuccess: (user: AuthUser) => void
}

export function MfaChallengeModal({ onClose, onSuccess }: MfaChallengeModalProps) {
  const [code, setCode] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const dialogRef = useRef<HTMLDialogElement>(null)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    const dialog = dialogRef.current
    const previousFocus = document.activeElement as HTMLElement | null
    dialog?.showModal()

    return () => {
      mountedRef.current = false
      dialog?.close()
      previousFocus?.focus()
    }
  }, [])

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (pending) return
    const cleaned = code.trim()
    if (cleaned.length < 6) {
      setError('Enter your 6-digit authenticator code or 8-character recovery code.')
      return
    }
    setPending(true)
    setError('')
    try {
      const res = await authApi.verifyMfaChallenge(cleaned)
      if (!mountedRef.current) return
      onSuccess(res.user)
    } catch (err) {
      if (!mountedRef.current) return
      setError(err instanceof Error ? err.message : 'Invalid authenticator or recovery code.')
    } finally {
      if (mountedRef.current) setPending(false)
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="mfa-challenge-title"
      onCancel={(e) => {
        e.preventDefault()
        if (!pending) onClose()
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current && !pending) onClose()
      }}
      className="ghoomi-otp-modal m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-border bg-card p-6 text-foreground shadow-2xl backdrop:bg-black/60 backdrop:backdrop-blur-xs"
    >
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <ShieldCheck size={20} />
          </div>
          <div>
            <h3 id="mfa-challenge-title" className="text-lg font-bold tracking-tight">
              Two-Factor Verification
            </h3>
            <p className="text-xs text-muted-foreground">Authenticator app or single-use recovery code</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={pending}
          aria-label="Close verification dialog"
          className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
        >
          <X size={18} />
        </button>
      </div>

      <p className="mb-4 text-sm text-muted-foreground">
        Enter the 6-digit code from your authenticator app, or an unused recovery code (`XXXX-XXXX`).
      </p>

      <form onSubmit={handleSubmit} className="space-y-4">
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold text-foreground">Verification Code</span>
          <div className="relative">
            <KeyRound
              size={16}
              className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted-foreground"
            />
            <input
              type="text"
              autoFocus
              required
              autoComplete="one-time-code"
              value={code}
              onChange={(e) => {
                setCode(e.target.value)
                setError('')
              }}
              placeholder="123456 or XXXX-XXXX"
              className="h-11 w-full rounded-xl border border-input bg-background pr-4 pl-10 text-sm font-medium tracking-wider outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
          </div>
        </label>

        {error && (
          <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={pending}
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60"
        >
          {pending && <Loader2 size={16} className="animate-spin" />}
          {pending ? 'Verifying...' : 'Verify & Sign In'}
        </button>
      </form>
    </dialog>
  )
}
