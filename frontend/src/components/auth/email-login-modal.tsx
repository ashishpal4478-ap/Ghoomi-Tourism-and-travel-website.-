'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowRight, Loader2, Mail, ShieldCheck, Smartphone, X } from 'lucide-react'
import { useOtpCountdown } from '@/hooks/useOtpCountdown'
import { authApi, type AuthUser } from '@/services/auth-api'
import { emailError, isMobileNumber, normalizeMobileNumber } from './validation'

type OtpChannel = 'email' | 'mobile'

type SharedModalProps = {
  onClose: () => void
  onSuccess: (role?: AuthUser['role']) => void
  onMfaRequired?: () => void
  initialValue?: string
  mode: OtpChannel
}

type EmailLoginModalProps = {
  onClose: () => void
  onSuccess: (role?: AuthUser['role']) => void
  onMfaRequired?: () => void
  initialEmail?: string
}

type MobileLoginModalProps = {
  onClose: () => void
  onSuccess: (role?: AuthUser['role']) => void
  onMfaRequired?: () => void
  initialPhone?: string
}

const CHANNEL_COPY = {
  email: {
    title: 'Continue with Email',
    otpTitle: 'Verify your email',
    intro: 'Enter your registered email address to receive a verification code.',
    otpIntro: 'Enter the 6-digit code sent to your email, if your account is eligible.',
    inputLabel: 'Email Address',
    inputType: 'email' as const,
    autoComplete: 'email',
    placeholder: 'Enter your email',
    changeLabel: 'Change email',
    closeLabel: 'Close email login',
    sentNotice: 'Verification code requested. Enter the 6-digit OTP below.',
  },
  mobile: {
    title: 'Continue with Mobile OTP',
    otpTitle: 'Verify your mobile',
    intro: 'Enter your registered Indian mobile number to receive a 6-digit SMS OTP.',
    otpIntro: 'Enter the 6-digit SMS code sent to your mobile number, if your account is eligible.',
    inputLabel: 'Mobile Number',
    inputType: 'tel' as const,
    autoComplete: 'tel',
    placeholder: '+91 9876543210',
    changeLabel: 'Change number',
    closeLabel: 'Close mobile login',
    sentNotice: 'SMS verification code requested (expires in 5 minutes).',
  },
}

function OtpLoginModal({ onClose, onSuccess, onMfaRequired, initialValue = '', mode }: SharedModalProps) {
  const copy = CHANNEL_COPY[mode]
  const [step, setStep] = useState<'target' | 'otp'>('target')
  const [target, setTarget] = useState(initialValue)
  const [otp, setOtp] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [countdown, setCountdown] = useOtpCountdown(0)

  const dialogRef = useRef<HTMLDialogElement>(null)
  const busyRef = useRef(false)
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

  const sendOtp = async () => {
    if (busyRef.current || countdown > 0) return

    let normalizedTarget = target.trim()
    if (mode === 'email') {
      normalizedTarget = normalizedTarget.toLowerCase()
      const err = emailError(normalizedTarget)
      if (err) {
        setError(err)
        return
      }
    } else {
      if (!isMobileNumber(normalizedTarget)) {
        setError('Please enter a valid 10-digit Indian or E.164 mobile number.')
        return
      }
      normalizedTarget = normalizeMobileNumber(normalizedTarget)
    }

    busyRef.current = true
    setPending(true)
    setError('')
    setNotice('')

    try {
      const response =
        mode === 'email'
          ? await authApi.sendLoginOtp(normalizedTarget)
          : await authApi.sendMobileOtp(normalizedTarget)
      if (!mountedRef.current) return
      setTarget(normalizedTarget)
      setStep('otp')
      setOtp('')
      setNotice(response.message || copy.sentNotice)
      setCountdown(response.retryAfterSeconds ?? 60)
    } catch (e) {
      if (!mountedRef.current) return
      setError(e instanceof Error ? e.message : 'Unable to send verification code.')
    } finally {
      busyRef.current = false
      if (mountedRef.current) {
        setPending(false)
      }
    }
  }

  const verifyOtp = async () => {
    if (busyRef.current) return

    if (!/^\d{6}$/.test(otp)) {
      setError('Please enter a valid 6-digit verification code.')
      return
    }

    busyRef.current = true
    setPending(true)
    setError('')
    setNotice('')

    try {
      const loginRes =
        mode === 'email'
          ? await authApi.verifyLoginOtp(target, otp)
          : await authApi.verifyMobileOtp(target, otp)
      if (!mountedRef.current) return
      if (loginRes.mfaRequired && onMfaRequired) {
        onMfaRequired()
        return
      }
      const meRes = await authApi.me()
      if (!mountedRef.current) return
      onSuccess(meRes.user?.role ?? loginRes.user?.role)
    } catch (e) {
      if (!mountedRef.current) return
      setError(e instanceof Error ? e.message : 'Unable to verify the code.')
    } finally {
      busyRef.current = false
      if (mountedRef.current) {
        setPending(false)
      }
    }
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (step === 'target') {
      void sendOtp()
    } else {
      void verifyOtp()
    }
  }

  const changeTarget = () => {
    if (pending) return
    setStep('target')
    setOtp('')
    setError('')
    setNotice('')
  }

  const inputId = mode === 'email' ? 'modal-login-email' : 'modal-login-mobile'

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="otp-login-title"
      onCancel={(event) => {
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
      <button
        type="button"
        aria-label={copy.closeLabel}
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

      <div className="mb-5 flex justify-center">
        <div
          className="
            flex h-14 w-14 items-center justify-center
            rounded-xl bg-primary/10 text-primary
          "
        >
          {step === 'otp' ? (
            <ShieldCheck size={28} strokeWidth={1.8} />
          ) : mode === 'email' ? (
            <Mail size={28} strokeWidth={1.8} />
          ) : (
            <Smartphone size={28} strokeWidth={1.8} />
          )}
        </div>
      </div>

      <h2 id="otp-login-title" className="text-center font-display text-2xl font-bold">
        {step === 'target' ? copy.title : copy.otpTitle}
      </h2>

      <p className="mt-3 text-center text-sm leading-relaxed text-muted-foreground">
        {step === 'target' ? copy.intro : copy.otpIntro}
      </p>

      {step === 'otp' && <p className="mt-2 break-all text-center text-sm font-semibold">{target}</p>}

      <form noValidate onSubmit={handleSubmit} className="mt-7 flex flex-col gap-5">
        {step === 'target' && (
          <div className="flex flex-col gap-2">
            <label htmlFor={inputId} className="text-sm font-medium">
              {copy.inputLabel}
            </label>
            <div
              className="
                flex items-center gap-3 rounded-lg
                border border-border px-4
                focus-within:border-primary
              "
            >
              {mode === 'email' ? (
                <Mail size={19} className="shrink-0 text-muted-foreground" aria-hidden="true" />
              ) : (
                <Smartphone size={19} className="shrink-0 text-muted-foreground" aria-hidden="true" />
              )}
              <input
                id={inputId}
                type={copy.inputType}
                autoComplete={copy.autoComplete}
                autoFocus
                required
                disabled={pending}
                value={target}
                onChange={(event) => {
                  setTarget(event.target.value)
                  setError('')
                }}
                placeholder={copy.placeholder}
                className="h-12 w-full min-w-0 bg-transparent text-sm outline-none"
              />
            </div>
          </div>
        )}

        {step === 'otp' && (
          <div className="flex flex-col gap-3">
            <label htmlFor="modal-login-otp" className="text-sm font-medium">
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
              onChange={(event) => {
                setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))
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

        {notice && !error && (
          <p role="status" className="text-center text-xs font-medium text-secondary">
            {notice}
          </p>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={pending}
          className="
            flex h-12 w-full items-center justify-center gap-2
            rounded-lg bg-primary px-5
            text-sm font-semibold text-white
            hover:bg-primary/90
            disabled:opacity-60
          "
        >
          {pending ? (
            <Loader2 size={20} className="animate-spin" />
          ) : step === 'target' ? (
            <>
              <span>Send OTP</span>
              <ArrowRight size={17} />
            </>
          ) : (
            <span>Verify &amp; Login</span>
          )}
        </button>

        {step === 'otp' && (
          <div className="mt-1 flex items-center justify-between text-xs text-muted-foreground">
            <button
              type="button"
              disabled={pending}
              onClick={changeTarget}
              className="inline-flex items-center gap-1 hover:text-foreground disabled:opacity-50"
            >
              <ArrowLeft size={14} />
              <span>{copy.changeLabel}</span>
            </button>

            <button
              type="button"
              disabled={pending || countdown > 0}
              onClick={() => void sendOtp()}
              className="font-medium text-primary hover:underline disabled:opacity-50"
            >
              {countdown > 0 ? `Resend in ${countdown}s` : 'Resend code'}
            </button>
          </div>
        )}
      </form>
    </dialog>
  )
}

export function EmailLoginModal({ initialEmail = '', onClose, onSuccess, onMfaRequired }: EmailLoginModalProps) {
  return (
    <OtpLoginModal
      mode="email"
      initialValue={initialEmail}
      onClose={onClose}
      onSuccess={onSuccess}
      onMfaRequired={onMfaRequired}
    />
  )
}

export function MobileLoginModal({ initialPhone = '', onClose, onSuccess, onMfaRequired }: MobileLoginModalProps) {
  return (
    <OtpLoginModal
      mode="mobile"
      initialValue={initialPhone}
      onClose={onClose}
      onSuccess={onSuccess}
      onMfaRequired={onMfaRequired}
    />
  )
}
