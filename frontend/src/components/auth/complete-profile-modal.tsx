'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  AtSign,
  CircleAlert,
  Loader2,
  Mail,
  Phone,
  ShieldCheck,
  UserRound,
  X,
} from 'lucide-react'
import type { AuthUser } from '@/services/auth-api'
import type { ProfileCompletionInput } from '@/services/ghoomi-api'
import {
  mobileError,
  normalizeMobileNumber,
  normalizeUsername,
  usernameError,
} from './validation'

type CompleteProfileModalProps = {
  user: AuthUser
  onClose: () => void
  onSave: (details: ProfileCompletionInput) => Promise<void>
}

export function CompleteProfileModal({
  user,
  onClose,
  onSave,
}: CompleteProfileModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const savingRef = useRef(false)

  const [name, setName] = useState(user.name || '')
  const [username, setUsername] = useState(user.username || '')
  const [phone, setPhone] = useState(user.phone || '')

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const missingName = !user.name?.trim()
  const missingUsername = !user.username?.trim()
  const missingPhone = !user.phone?.trim()

  useEffect(() => {
    const dialog = dialogRef.current
    const previousFocus = document.activeElement as HTMLElement | null
    if (dialog && !dialog.open) {
      dialog.showModal()
    }
    return () => {
      if (dialog?.open) {
        dialog.close()
      }
      previousFocus?.focus()
    }
  }, [])

  const handleClose = () => {
    if (!savingRef.current) {
      onClose()
    }
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (savingRef.current) return

    setError(null)

    if (missingName && !name.trim()) {
      setError('Please enter your full name.')
      return
    }

    if (missingUsername) {
      const message = usernameError(username)
      if (message) {
        setError(message)
        return
      }
    }

    if (missingPhone) {
      const message = mobileError(phone)
      if (message) {
        setError(message)
        return
      }
    }

    const details: ProfileCompletionInput = {}
    if (missingName) details.name = name.trim()
    if (missingUsername) details.username = normalizeUsername(username)
    if (missingPhone) details.phone = normalizeMobileNumber(phone)

    savingRef.current = true
    setSaving(true)

    try {
      await onSave(details)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to save your profile. Please try again.'
      )
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="complete-profile-title"
      aria-describedby="complete-profile-description"
      onCancel={(event) => {
        event.preventDefault()
        handleClose()
      }}
      className="
        fixed inset-0 m-auto
        w-[calc(100%-2rem)]
        max-w-md
        max-h-[90dvh]
        overflow-y-auto
        rounded-[24px]
        border border-border
        bg-card
        p-0
        text-foreground
        shadow-2xl
        backdrop:bg-slate-950/50
        backdrop:backdrop-blur-sm
      "
    >
      <div className="relative p-6 sm:p-7">
        <button
          type="button"
          onClick={handleClose}
          disabled={saving}
          aria-label="Close profile completion"
          className="
            absolute right-4 top-4
            flex size-9 items-center justify-center
            rounded-full
            text-muted-foreground
            transition-colors
            hover:bg-muted
            hover:text-foreground
            disabled:opacity-50
          "
        >
          <X size={19} />
        </button>

        <div className="mb-6">
          <div
            className="
              mb-4 flex size-12
              items-center justify-center
              rounded-2xl
              bg-primary/10
              text-primary
            "
          >
            <UserRound size={24} />
          </div>

          <h2
            id="complete-profile-title"
            className="font-display text-2xl font-bold text-foreground"
          >
            Complete Your Profile
          </h2>

          <p
            id="complete-profile-description"
            className="mt-2 text-sm leading-relaxed text-muted-foreground"
          >
            Complete your account details to continue with your GHOOMI booking.
          </p>
        </div>

        <form noValidate onSubmit={handleSubmit} className="space-y-4">
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold">Full Name</span>
            <div className="relative">
              <UserRound
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <input
                type="text"
                value={name}
                onChange={(event) => {
                  setName(event.target.value)
                  setError(null)
                }}
                readOnly={!missingName}
                disabled={saving}
                required={missingName}
                autoComplete="name"
                placeholder="Enter your full name"
                className="recovery-input pl-10 text-sm read-only:bg-muted/40"
              />
            </div>
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold">Username</span>
            <div className="relative">
              <AtSign
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <input
                type="text"
                value={username}
                onChange={(event) => {
                  setUsername(event.target.value)
                  setError(null)
                }}
                readOnly={!missingUsername}
                disabled={saving}
                required={missingUsername}
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={20}
                placeholder="Choose your username"
                className="recovery-input pl-10 text-sm read-only:bg-muted/40"
              />
            </div>
            {missingUsername && (
              <p className="mt-1 text-[11px] text-muted-foreground">
                Use 4–20 letters, numbers, dots or underscores.
              </p>
            )}
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold">Email Address</span>
            <div className="relative">
              <Mail
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <input
                type="email"
                value={user.email}
                readOnly
                disabled
                aria-readonly="true"
                className="recovery-input bg-muted/40 pl-10 text-sm text-muted-foreground"
              />
            </div>
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold">Mobile Number</span>
            <div className="relative">
              <Phone
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <input
                type="tel"
                value={phone}
                onChange={(event) => {
                  setPhone(event.target.value)
                  setError(null)
                }}
                readOnly={!missingPhone}
                disabled={saving}
                required={missingPhone}
                autoComplete="tel"
                placeholder="+91 98765 43210"
                className="recovery-input pl-10 text-sm read-only:bg-muted/40"
              />
            </div>
          </label>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-destructive/20 bg-destructive/10 px-3.5 py-2.5 text-xs font-medium text-destructive"
            >
              <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center gap-2 rounded-xl bg-muted/40 px-3.5 py-2.5 text-[11px] text-muted-foreground">
            <ShieldCheck aria-hidden="true" className="size-4 shrink-0 text-primary" />
            <span>Your details will be verified with your GHOOMI account.</span>
          </div>

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={handleClose}
              disabled={saving}
              className="h-11 rounded-full border border-border px-5 text-sm font-semibold text-foreground transition-colors hover:bg-muted disabled:opacity-50"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={saving}
              aria-busy={saving}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground shadow-[0_8px_20px_-8px_rgb(37_99_235/0.55)] transition hover:bg-primary/90 disabled:opacity-60"
            >
              {saving && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}
              {saving ? 'Saving Profile...' : 'Save & Continue Booking'}
            </button>
          </div>
        </form>
      </div>
    </dialog>
  )
}
