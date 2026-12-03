'use client'
import { useEffect, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { RecoveryShell } from '@/components/auth/recovery-shell'
import { RecoveryInput, RecoveryButton, RecoveryFeedback } from '@/components/auth/recovery-controls'
import { useToast } from '@/components/ghoomi/toast-provider'
import { authApi } from '@/services/auth-api'
export default function VerifyOtpPage() {
  const router = useRouter()
  const { showToast } = useToast()
  const [email, setEmail] = useState('')
  const [otp, setOtp] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [resendUntil, setResendUntil] = useState(0)
  const [secondsLeft, setSecondsLeft] = useState(0)
  useEffect(() => { setEmail(sessionStorage.getItem('ghoomi-reset-email') ?? '') }, [])
  useEffect(() => {
    if (!resendUntil) return
    const refresh = () => setSecondsLeft(Math.max(0, Math.ceil((resendUntil - Date.now()) / 1000)))
    refresh(); const id = window.setInterval(refresh, 1000); return () => window.clearInterval(id)
  }, [resendUntil])
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); setError(null); setMessage(null)
    if (!email) {
      const msg = 'Start with the Forgot Password form to request a code.'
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
      // Backend verifies OTP and MUST issue a short-lived HttpOnly reset grant cookie.
      const res = await authApi.verifyOtp(email, otp)
      showToast({ type: 'success', title: 'Verified', message: res.message || 'OTP verified successfully.' })
      router.push('/reset-password')
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'OTP verification failed.'
      setError(msg)
      showToast({ type: 'error', title: 'Verification failed', message: msg })
    }
    finally { setPending(false) }
  }
  const resend = async () => {
    if (pending || secondsLeft > 0 || !email) return
    setError(null); setMessage(null); setPending(true)
    try {
      const result = await authApi.forgotPassword(email)
      const sec = Number.isFinite(result.retryAfterSeconds) ? Math.max(0, Number(result.retryAfterSeconds)) : 60
      setResendUntil(Date.now() + sec * 1000)
      const msg = result.message || 'The server accepted your OTP resend request. Check your email if it is eligible.'
      setMessage(msg)
      showToast({ type: 'success', title: 'OTP Resent', message: msg })
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to resend OTP.'
      setError(msg)
      showToast({ type: 'error', title: 'Resend failed', message: msg })
    }
    finally { setPending(false) }
  }
  return <RecoveryShell title="Verify your email" subtitle="Enter the six-digit code from your email. The code is validated by the server, not this page.">
    <form noValidate onSubmit={submit} className="space-y-5">
      <p className="text-xs text-muted-foreground">{email ? `Verification requested for ${email}` : 'No password reset request found in this browser tab.'}</p>
      <RecoveryInput label="Six-digit OTP" type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}" required value={otp} onChange={e => setOtp(e.target.value.replace(/\D/g, '').slice(0,6))} placeholder="Enter code" />
      <RecoveryFeedback error={error} message={message} />
      <RecoveryButton loading={pending}>Verify OTP</RecoveryButton>
    </form>
    <button type="button" disabled={!email || pending || secondsLeft > 0} onClick={resend} className="mt-5 w-full text-center text-sm font-semibold text-primary disabled:text-muted-foreground">
      {secondsLeft > 0 ? `Resend available in ${secondsLeft}s` : 'Resend OTP'}
    </button>
  </RecoveryShell>
}
