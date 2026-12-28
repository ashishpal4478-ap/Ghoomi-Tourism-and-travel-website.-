'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Mail, ShieldCheck, X, ArrowLeft, ArrowRight, Loader2 } from 'lucide-react'
import { authApi, type AuthUser } from '@/services/auth-api'
import { getAuthDestination } from '@/lib/auth-navigation'
import { emailError } from './validation'

type EmailLoginModalProps = {
    onClose: () => void
    onSuccess: (user: AuthUser) => void
    initialEmail?: string
}

export function EmailLoginModal({
    onClose,
    onSuccess,
    initialEmail = ''
}: EmailLoginModalProps) {

    const [step, setStep] = useState<'email' | 'otp'>('email')
    const [email, setEmail] = useState(initialEmail)
    const [otp, setOtp] = useState('')
    const [pending, setPending] = useState(false)
    const [error, setError] = useState('')
    const [countdown, setCountdown] = useState(0)

    const dialogRef = useRef<HTMLDialogElement>(null)
    const busyRef = useRef(false)
    const mountedRef = useRef(true)

    // Open modal and manage keyboard focus.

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

    // OTP resend countdown.

    useEffect(() => {
        if (countdown <= 0) return

        const timer = window.setTimeout(() => {
            setCountdown(value => Math.max(0, value - 1))
        }, 1000)

        return () => window.clearTimeout(timer)
    }, [countdown])

    // Send email login OTP.

    const sendOtp = async () => {
        if (busyRef.current || countdown > 0) return

        const normalizedEmail = email.trim().toLowerCase()
        const validationError = emailError(normalizedEmail)

        if (validationError) {
            setError(validationError)
            return
        }

        busyRef.current = true
        setPending(true)
        setError('')

        try {
            const response = await authApi.sendLoginOtp(normalizedEmail)

            if (!mountedRef.current) return

            setEmail(normalizedEmail)
            setStep('otp')
            setOtp('')
            setCountdown(response.retryAfterSeconds ?? 60)

        } catch (e) {
            if (!mountedRef.current) return

            setError(
                e instanceof Error
                    ? e.message
                    : 'Unable to send verification code.'
            )

        } finally {
            busyRef.current = false

            if (mountedRef.current) {
                setPending(false)
            }
        }
    }

    // Verify OTP and confirm backend session.

    const verifyOtp = async () => {
        if (busyRef.current) return

        if (!/^\d{6}$/.test(otp)) {
            setError('Please enter a valid 6-digit verification code.')
            return
        }

        busyRef.current = true
        setPending(true)
        setError('')

        try {
            await authApi.verifyLoginOtp(email, otp)

            // Confirm genuine authenticated backend session.
            const { user } = await authApi.me()

            if (!mountedRef.current) return

            // Validate account status and role before reporting success.
            getAuthDestination(user)

            // Pass the verified user to the parent component.
            onSuccess(user)

        } catch (e) {
            if (!mountedRef.current) return

            setError(
                e instanceof Error
                    ? e.message
                    : 'Unable to verify the code.'
            )

        } finally {
            busyRef.current = false

            if (mountedRef.current) {
                setPending(false)
            }
        }
    }

    const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault()

        if (step === 'email') {
            void sendOtp()
        } else {
            void verifyOtp()
        }
    }

    const changeEmail = () => {
        if (pending) return

        setStep('email')
        setOtp('')
        setError('')
    }

    return (
        <dialog
            ref={dialogRef}
            aria-labelledby="email-login-title"
            onCancel={event => {
                event.preventDefault()
                if (!pending) onClose()
            }}
            className="
        fixed inset-0 m-auto
        w-[calc(100%-32px)] max-w-[440px]
        max-h-[90vh] overflow-y-auto
        rounded-2xl border border-border
        bg-background text-foreground
        p-8 shadow-xl
        backdrop:bg-black/40
        backdrop:backdrop-blur-[2px]
      "
        >

            {/* Close button */}

            <button
                type="button"
                aria-label="Close email login"
                disabled={pending}
                onClick={onClose}
                className="
          absolute right-4 top-4
          rounded-full p-2
          text-muted-foreground
          hover:bg-muted
          disabled:opacity-50
        "
            >
                <X size={20} />
            </button>

            {/* Modal icon */}

            <div className="mb-5 flex justify-center">

                <div className="
          flex h-14 w-14 items-center justify-center
          rounded-xl bg-primary/10 text-primary
        ">
                    {step === 'email'
                        ? <Mail size={28} strokeWidth={1.8} />
                        : <ShieldCheck size={28} strokeWidth={1.8} />
                    }
                </div>

            </div>

            {/* Heading */}

            <h2
                id="email-login-title"
                className="text-center font-display text-2xl font-bold"
            >
                {step === 'email'
                    ? 'Continue with Email'
                    : 'Verify your email'}
            </h2>

            <p className="mt-3 text-center text-sm leading-relaxed text-muted-foreground">
                {step === 'email'
                    ? "Enter your registered email address to receive a verification code."
                    : 'Enter the 6-digit code sent to your email, if your account is eligible.'}
            </p>

            {step === 'otp' && (
                <p className="mt-2 break-all text-center text-sm font-semibold">
                    {email}
                </p>
            )}

            <form
                noValidate
                onSubmit={handleSubmit}
                className="mt-7 flex flex-col gap-5"
            >

                {/* Email input */}

                {step === 'email' && (
                    <div className="flex flex-col gap-2">

                        <label
                            htmlFor="modal-login-email"
                            className="text-sm font-medium"
                        >
                            Email Address
                        </label>

                        <div className="
              flex items-center gap-3 rounded-lg
              border border-border px-4
              focus-within:border-primary
            ">

                            <Mail
                                size={19}
                                className="shrink-0 text-muted-foreground"
                                aria-hidden="true"
                            />

                            <input
                                id="modal-login-email"
                                type="email"
                                autoComplete="email"
                                autoFocus
                                required
                                disabled={pending}
                                value={email}
                                onChange={event => {
                                    setEmail(event.target.value)
                                    setError('')
                                }}
                                placeholder="Enter your email"
                                className="
                  h-12 w-full min-w-0
                  bg-transparent text-sm outline-none
                "
                            />

                        </div>

                    </div>
                )}

                {/* OTP input */}

                {step === 'otp' && (
                    <div className="flex flex-col gap-3">

                        <label
                            htmlFor="modal-login-otp"
                            className="text-sm font-medium"
                        >
                            Verification Code
                        </label>

                        <input
                            id="modal-login-otp"
                            type="text"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            autoFocus
                            maxLength={6}
                            required
                            disabled={pending}
                            value={otp}
                            onChange={event => {
                                setOtp(
                                    event.target.value
                                        .replace(/\D/g, '')
                                        .slice(0, 6)
                                )
                                setError('')
                            }}
                            placeholder="000000"
                            className="
                h-14 w-full rounded-lg
                border border-border bg-background
                text-center text-2xl font-semibold
                tracking-[0.4em]
                outline-none focus:border-primary
              "
                        />

                    </div>
                )}

                {/* Error message */}

                {error && (
                    <div
                        role="alert"
                        className="
              rounded-lg border border-red-200
              bg-red-50 px-4 py-3
              text-sm text-red-700
            "
                    >
                        {error}
                    </div>
                )}

                {/* Primary action */}

                <button
                    type="submit"
                    disabled={
                        pending ||
                        (step === 'otp' && otp.length !== 6) ||
                        (step === 'email' && countdown > 0)
                    }
                    className="
            flex h-12 w-full items-center
            justify-center gap-2 rounded-full
            bg-primary text-sm font-semibold text-white
            transition-opacity hover:opacity-90
            disabled:cursor-not-allowed disabled:opacity-60
          "
                >

                    {pending ? (
                        <>
                            <Loader2 size={18} className="animate-spin" />

                            {step === 'email'
                                ? 'Sending code...'
                                : 'Verifying...'}
                        </>
                    ) : (
                        <>
                            {step === 'email'
                                ? countdown > 0
                                    ? `Send OTP in ${countdown}s`
                                    : 'Send OTP'
                                : 'Verify & Login'}

                            <ArrowRight size={18} />
                        </>
                    )}

                </button>

            </form>

            {/* Resend and change email */}

            {step === 'otp' && (
                <div className="mt-5 flex flex-col items-center gap-3">

                    <button
                        type="button"
                        onClick={() => void sendOtp()}
                        disabled={countdown > 0 || pending}
                        className="
              text-sm font-semibold text-primary
              hover:underline disabled:opacity-50
              disabled:no-underline
            "
                    >
                        {countdown > 0
                            ? `Resend OTP in ${countdown}s`
                            : 'Resend OTP'}
                    </button>

                    <button
                        type="button"
                        disabled={pending}
                        onClick={changeEmail}
                        className="
              text-sm text-muted-foreground
              hover:text-primary
            "
                    >
                        Change email address
                    </button>

                </div>
            )}

            {/* Back to existing login */}

            <button
                type="button"
                disabled={pending}
                onClick={onClose}
                className="
          mx-auto mt-6 flex items-center gap-2
          text-sm font-medium text-muted-foreground
          hover:text-primary
        "
            >
                <ArrowLeft size={16} />
                Back to Login
            </button>

        </dialog>
    )
}