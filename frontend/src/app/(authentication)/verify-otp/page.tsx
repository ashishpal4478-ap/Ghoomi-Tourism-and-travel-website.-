'use client'
import { Suspense, useEffect, useState, type FormEvent } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { RecoveryShell } from '@/components/auth/recovery-shell'
import { RecoveryInput, RecoveryButton, RecoveryFeedback } from '@/components/auth/recovery-controls'
import { useToast } from '@/components/ghoomi/toast-provider'
import { authApi } from '@/services/auth-api'

function VerifyOtpContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const isSignupMode = searchParams.get('mode') === 'signup'
  const { showToast } = useToast()
  const [email, setEmail] = useState('')
  const [otp, setOtp] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [resendUntil, setResendUntil] = useState(0)
  const [secondsLeft, setSecondsLeft] = useState(0)

  useEffect(() => {
    const emailKey = isSignupMode ? 'ghoomi-signup-email' : 'ghoomi-reset-email'
    setEmail(sessionStorage.getItem(emailKey) ?? '')
    if (isSignupMode) {
      const storedUntil = Number(sessionStorage.getItem('ghoomi-signup-resend-until') || '0')
      if (Number.isFinite(storedUntil) && storedUntil > Date.now()) {
        setResendUntil(storedUntil)
      }
    }
  }, [isSignupMode])

  useEffect(() => {
    if (!resendUntil) return
    const refresh = () => setSecondsLeft(Math.max(0, Math.ceil((resendUntil - Date.now()) / 1000)))
    refresh()
    const id = window.setInterval(refresh, 1000)
    return () => window.clearInterval(id)
  }, [resendUntil])

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setError(null)
    setMessage(null)
    if (!email) {
      const msg = isSignupMode
        ? 'Complete the signup form first to receive a verification code.'
        : 'Start with the Forgot Password form to request a code.'
      setError(msg)
      showToast({ type: 'error', title: 'Missing email', message: msg })
      return
    }
    if (!/^\d{6}$/.test(otp)) {
      const msg = 'Enter the six-digit OTP.'
      setError(msg)
      showToast({ type: 'error', title: 'Invalid OTP', message: msg })
      return
    }
    setPending(true)
    try {
      if (isSignupMode) {
        const res = await authApi.verifySignupOtp(email, otp)
        sessionStorage.removeItem('ghoomi-signup-email')
        sessionStorage.removeItem('ghoomi-signup-resend-until')
        const okMsg = res.message || 'Email verified successfully. You can now sign in.'
        setMessage(okMsg)
        showToast({ type: 'success', title: 'Email Verified', message: okMsg })
        router.push('/login?verified=1')
      } else {
        // Backend verifies OTP and MUST issue a short-lived HttpOnly reset grant cookie.
        const res = await authApi.verifyOtp(email, otp)
        showToast({ type: 'success', title: 'Verified', message: res.message || 'OTP verified successfully.' })
        router.push('/reset-password')
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'OTP verification failed.'
      setError(msg)
      showToast({ type: 'error', title: 'Verification failed', message: msg })
    } finally {
      setPending(false)
    }
  }

  const resend = async () => {
    if (pending || secondsLeft > 0 || !email) return
    setError(null)
    setMessage(null)
    setPending(true)
    try {
      const result = isSignupMode ? await authApi.resendSignupOtp(email) : await authApi.forgotPassword(email)
      const sec = Number.isFinite(result.retryAfterSeconds) ? Math.max(0, Number(result.retryAfterSeconds)) : 60
      const nextUntil = Date.now() + sec * 1000
      setResendUntil(nextUntil)
      if (isSignupMode) {
        sessionStorage.setItem('ghoomi-signup-resend-until', String(nextUntil))
      }
      const msg =
        result.message || 'The server accepted your OTP resend request. Check your email if it is eligible.'
      setMessage(msg)
      showToast({ type: 'success', title: 'OTP Resent', message: msg })
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to resend OTP.'
      setError(msg)
      showToast({ type: 'error', title: 'Resend failed', message: msg })
    } finally {
      setPending(false)
    }
  }

  const subtitle = isSignupMode
    ? 'Enter the six-digit verification code sent to your email to activate your Ghoomi account.'
    : 'Enter the six-digit code from your email. The code is validated by the server, not this page.'

  return (
    <RecoveryShell title="Verify your email" subtitle={subtitle}>
      <form noValidate onSubmit={submit} className="space-y-5">
        <p className="text-xs text-muted-foreground">
          {email
            ? `Verification requested for ${email}`
            : isSignupMode
              ? 'No pending signup verification found in this browser tab.'
              : 'No password reset request found in this browser tab.'}
        </p>
        <RecoveryInput
          label="Six-digit OTP"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          pattern="[0-9]{6}"
          required
          value={otp}
          onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
          placeholder="Enter code"
        />
        <RecoveryFeedback error={error} message={message} />
        <RecoveryButton loading={pending}>
          {isSignupMode ? 'Verify & Activate Account' : 'Verify OTP'}
        </RecoveryButton>
      </form>
      <button
        type="button"
        disabled={!email || pending || secondsLeft > 0}
        onClick={resend}
        className="mt-5 w-full text-center text-sm font-semibold text-primary disabled:text-muted-foreground"
      >
        {secondsLeft > 0 ? `Resend available in ${secondsLeft}s` : 'Resend OTP'}
      </button>
    </RecoveryShell>
  )
}

export default function VerifyOtpPage() {
  return (
    <Suspense
      fallback={
        <RecoveryShell title="Verify your email" subtitle="Loading verification screen...">
          <p className="text-xs text-muted-foreground">Preparing OTP verification...</p>
        </RecoveryShell>
      }
    >
      <VerifyOtpContent />
    </Suspense>
  )
}
