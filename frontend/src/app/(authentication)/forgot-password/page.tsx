'use client'
import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { RecoveryShell } from '@/components/auth/recovery-shell'
import { RecoveryInput, RecoveryButton, RecoveryFeedback } from '@/components/auth/recovery-controls'
import { useToast } from '@/components/ghoomi/toast-provider'
import { authApi } from '@/services/auth-api'
import { emailError } from '@/components/auth/validation'
export default function ForgotPasswordPage() {
  const router = useRouter()
  const { showToast } = useToast()
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); setError(null)
    const invalid = emailError(email)
    if (invalid) {
      setError(invalid)
      showToast({ type: 'error', title: 'Invalid email', message: invalid })
      return
    }
    setPending(true)
    try {
      const res = await authApi.forgotPassword(email.trim())
      // Only email (not OTP/token/password) is kept in browser tab session storage.
      sessionStorage.setItem('ghoomi-reset-email', email.trim())
      showToast({ type: 'success', title: 'OTP Requested', message: res.message || 'Verification code sent to your email.' })
      router.push('/verify-otp')
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to request OTP.'
      setError(msg)
      showToast({ type: 'error', title: 'OTP Delivery', message: msg })
    }
    finally { setPending(false) }
  }
  return <RecoveryShell title="Forgot your password?" subtitle="Enter your email to request a one-time verification code. If your account is eligible, the server will arrange delivery.">
    <form noValidate onSubmit={submit} className="space-y-5"><RecoveryInput label="Email address" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="Enter your email address" /><RecoveryFeedback error={error} /><RecoveryButton loading={pending}>Send OTP</RecoveryButton></form>
  </RecoveryShell>
}
