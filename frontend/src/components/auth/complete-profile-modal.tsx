'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
    X,
    UserRound,
    AtSign,
    Phone,
    Mail,
    ShieldCheck,
    Loader2,
    CircleAlert,
} from 'lucide-react'

import type { AuthUser } from '@/services/auth-api'
import {
    usernameError,
    mobileError,
    normalizeUsername,
    normalizeMobileNumber,
} from './validation'

import type {
    ProfileCompletionInput
} from '@/services/ghoomi-api'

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

    // Open native accessible modal.
    useEffect(() => {
        const dialog = dialogRef.current

        if (dialog && !dialog.open) {
            dialog.showModal()
        }

        return () => {
            if (dialog?.open) {
                dialog.close()
            }
        }
    }, [])

    const handleClose = () => {
        if (!savingRef.current) {
            onClose()
        }
    }

    const handleSubmit = async (
        event: FormEvent<HTMLFormElement>
    ) => {
        event.preventDefault()

        if (savingRef.current) return

        setError(null)

        // Validate only missing profile fields.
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

        if (missingName) {
            details.name = name.trim()
        }

        if (missingUsername) {
            details.username = normalizeUsername(username)
        }

        if (missingPhone) {
            details.phone = normalizeMobileNumber(phone)
        }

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

                {/* Close button */}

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

                {/* Modal heading */}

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
                        className="
              font-display
              text-2xl
              font-bold
              text-foreground
            "
                    >
                        Complete Your Profile
                    </h2>

                    <p
                        id="complete-profile-description"
                        className="
              mt-2 text-sm
              leading-relaxed
              text-muted-foreground
            "
                    >
                        Complete your account details to continue
                        with your GHOOMI booking.
                    </p>

                </div>

                <form
                    noValidate
                    onSubmit={handleSubmit}
                    className="space-y-4"
                >

                    {/* Full Name */}

                    <label className="block">

                        <span className="mb-1.5 block text-xs font-semibold">
                            Full Name
                        </span>

                        <div className="relative">

                            <UserRound
                                aria-hidden="true"
                                className="
                  pointer-events-none
                  absolute left-3 top-1/2
                  size-4 -translate-y-1/2
                  text-muted-foreground
                "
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
                                className="
                  recovery-input
                  pl-10 text-sm
                  read-only:bg-muted/40
                "
                            />

                        </div>

                    </label>

                    {/* Username */}

                    <label className="block">

                        <span className="mb-1.5 block text-xs font-semibold">
                            Username
                        </span>

                        <div className="relative">

                            <AtSign
                                aria-hidden="true"
                                className="
                  pointer-events-none
                  absolute left-3 top-1/2
                  size-4 -translate-y-1/2
                  text-muted-foreground
                "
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
                                className="
                  recovery-input
                  pl-10 text-sm
                  read-only:bg-muted/40
                "
                            />

                        </div>

                        {missingUsername && (
                            <p className="mt-1 text-[11px] text-muted-foreground">
                                Use 4–20 letters, numbers, dots or underscores.
                            </p>
                        )}

                    </label>

                    {/* Mobile Number */}

                    <label className="block">

                        <span className="mb-1.5 block text-xs font-semibold">
                            Mobile Number
                        </span>

                        <div className="relative">

                            <Phone
                                aria-hidden="true"
                                className="
                  pointer-events-none
                  absolute left-3 top-1/2
                  size-4 -translate-y-1/2
                  text-muted-foreground
                "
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
                                placeholder="Enter mobile number"
                                className="
                  recovery-input
                  pl-10 text-sm
                  read-only:bg-muted/40
                "
                            />

                        </div>

                    </label>

                    {/* Authenticated Email */}

                    <label className="block">

                        <span className="mb-1.5 block text-xs font-semibold">
                            Email Address
                        </span>

                        <div className="relative">

                            <Mail
                                aria-hidden="true"
                                className="
                  pointer-events-none
                  absolute left-3 top-1/2
                  size-4 -translate-y-1/2
                  text-muted-foreground
                "
                            />

                            <input
                                type="email"
                                value={user.email || ''}
                                readOnly
                                className="
                  recovery-input
                  bg-muted/40
                  pl-10 text-sm
                "
                            />

                        </div>

                        <p className="mt-1 text-[11px] text-muted-foreground">
                            Email associated with your authenticated account.
                        </p>

                    </label>

                    {/* Privacy information */}

                    <div
                        className="
              flex items-start gap-2
              rounded-xl
              border border-border
              bg-muted/30
              p-3
            "
                    >
                        <ShieldCheck
                            aria-hidden="true"
                            className="mt-0.5 size-4 shrink-0 text-primary"
                        />

                        <p className="text-xs leading-relaxed text-muted-foreground">
                            Your account details will be used to manage
                            your bookings and travel services.
                        </p>
                    </div>

                    {/* Error message */}

                    {error && (
                        <p
                            role="alert"
                            className="
                flex items-center gap-2
                rounded-lg
                border border-destructive/20
                bg-destructive/5
                px-3 py-2.5
                text-xs font-medium
                text-destructive
              "
                        >
                            <CircleAlert
                                aria-hidden="true"
                                className="size-4 shrink-0"
                            />

                            {error}
                        </p>
                    )}

                    {/* Save button */}

                    <button
                        type="submit"
                        disabled={saving}
                        className="
              inline-flex h-11 w-full
              items-center justify-center gap-2
              rounded-full
              bg-primary
              px-5
              text-sm font-semibold
              text-primary-foreground
              transition-colors
              hover:bg-primary/90
              disabled:opacity-60
            "
                    >
                        {saving && (
                            <Loader2
                                aria-hidden="true"
                                className="size-4 animate-spin"
                            />
                        )}

                        {saving ? 'Saving profile...' : 'Save & Continue'}
                    </button>

                    {/* Maybe Later */}

                    <button
                        type="button"
                        onClick={handleClose}
                        disabled={saving}
                        className="
              w-full py-1
              text-sm font-medium
              text-muted-foreground
              transition-colors
              hover:text-foreground
              disabled:opacity-50
            "
                    >
                        Maybe Later
                    </button>

                </form>

            </div>

        </dialog>
    )
}