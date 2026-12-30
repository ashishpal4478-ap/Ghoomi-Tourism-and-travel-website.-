'use client'
import { Lock, UserRound } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { AuthField } from './auth-field'
import { EmailLoginModal, MobileLoginModal } from './email-login-modal'
import { MfaChallengeModal } from './mfa-challenge-modal'
import { Checkbox, Divider, EmailButton, FormAlert, FormShell, FormStatus, GoogleButton, MobileButton, PrimaryButton, staggerStyle } from './form-parts'
import { useToast } from '@/components/ghoomi/toast-provider'
import { useFormState } from './use-form-state'
import { useGoogleAuth } from './use-google-auth'
import { emailError, isMobileNumber, loginIdentifierError, normalizeLoginIdentifier } from './validation'
import { authApi, AuthApiError, getPostLoginRoute, invalidateSessionCache } from '@/services/auth-api'

const FIELDS = ['identifier', 'password'] as const
type Values = Record<(typeof FIELDS)[number], string>
function validate(values: Values) {
  const errors: Partial<Values> = {}
  errors.identifier = loginIdentifierError(values.identifier)
  if (!values.password) errors.password = 'Password is required'
  return errors
}

export function LoginForm({ active, onSwitch, className }: { active: boolean; onSwitch: () => void; className?: string }) {
  const router = useRouter()
  const { showToast } = useToast()
  const formRef = useRef<HTMLFormElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [needsVerification, setNeedsVerification] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [otpModalMode, setOtpModalMode] = useState<'email' | 'mobile' | 'mfa' | null>(null)
  const form = useFormState(FIELDS, validate, () => { setError(null); setNeedsVerification(false); setStatus(null) })
  const s = (i: number) => staggerStyle(i, 1)
  const identifierField = form.field('identifier')

  const startGooglePopupOrRedirect = useGoogleAuth({
    active,
    pending,
    setPending,
    setError,
    setStatus,
  })

  useEffect(() => {
    if (typeof window === 'undefined') return
    const params = new URLSearchParams(window.location.search)
    const oauthStatus = params.get('oauth')
    if (oauthStatus === 'success') {
      let active = true
      invalidateSessionCache()
      authApi
        .me()
        .then((res) => {
          if (!active) return
          const okMsg = 'Successfully signed in with Google!'
          setStatus(okMsg)
          showToast({ type: 'success', title: 'Welcome back', message: okMsg })
          router.push(getPostLoginRoute(res.user?.role))
        })
        .catch(() => {
          if (!active) return
          const failMsg = 'Unable to verify Google sign-in session. Please try again.'
          setStatus(null)
          setError(failMsg)
          showToast({ type: 'error', title: 'Google Sign-In', message: failMsg })
        })
      return () => {
        active = false
      }
    } else if (oauthStatus === 'mfa_required') {
      setStatus('Google identity verified. Complete two-factor authentication below.')
      setOtpModalMode('mfa')
    } else if (oauthStatus === 'error') {
      const rawMessage = params.get('message')
      let msg = 'Google authentication was not completed.'
      if (rawMessage) {
        try {
          msg = decodeURIComponent(rawMessage)
        } catch {
          msg = rawMessage
        }
      }
      setError(msg)
      showToast({ type: 'error', title: 'Google Sign-In', message: msg })
    } else if (params.get('verified') === '1') {
      const verifiedMsg = 'Email verified successfully. Please sign in to continue.'
      setStatus(verifiedMsg)
      showToast({ type: 'success', title: 'Account Verified', message: verifiedMsg })
    }
  }, [router, showToast])

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const element = event.currentTarget
    setStatus(null)
    setNeedsVerification(false)
    if (!form.submit()) {
      showToast({ type: 'error', title: 'Check your details', message: 'Please enter valid login credentials.' })
      requestAnimationFrame(() => element.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus())
      return
    }
    setPending(true)
    setError(null)
    try {
      const rememberChecked = Boolean(
        formRef.current?.querySelector<HTMLInputElement>('[name="remember"]')?.checked ??
          element.querySelector<HTMLInputElement>('[name="remember"]')?.checked
      )
      const response = await authApi.login({
        identifier: normalizeLoginIdentifier(form.values.identifier),
        password: form.values.password,
        rememberMe: rememberChecked,
      })
      if (response.mfaRequired) {
        const challengeMsg = response.message || 'Two-factor authentication code required.'
        setStatus(challengeMsg)
        setOtpModalMode('mfa')
        return
      }
      const msg = response.message || 'Login successful!'
      setStatus(msg)
      showToast({ type: 'success', title: 'Welcome back', message: msg })
      router.push(getPostLoginRoute(response.user?.role))
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Unable to sign in.'
      setError(msg)
      if (e instanceof AuthApiError && e.code === 'EMAIL_NOT_VERIFIED') {
        setNeedsVerification(true)
        if (typeof window !== 'undefined' && !emailError(form.values.identifier)) {
          sessionStorage.setItem('ghoomi-signup-email', form.values.identifier.trim().toLowerCase())
        }
      }
      showToast({ type: 'error', title: 'Login failed', message: msg })
    } finally {
      setPending(false)
    }
  }

  const handleGoogle = async () => {
    if (typeof window === 'undefined') {
      await authApi.startGoogleAuth()
      return
    }
    await startGooglePopupOrRedirect()
  }

  const handleContinueWithEmail = () => {
    setError(null)
    setNeedsVerification(false)
    setStatus(null)
    setOtpModalMode('email')
  }

  const handleContinueWithMobile = () => {
    setError(null)
    setNeedsVerification(false)
    setStatus(null)
    setOtpModalMode('mobile')
  }

  return (
    <FormShell active={active} className={className} sizeVariant="large">
      <div className="ghoomi-login-glass mx-auto w-full max-w-[404px] px-6 py-6 sm:px-8 sm:py-7 md:px-7 md:py-6 lg:px-9 lg:py-7">
        <div className="mb-5 flex flex-col items-center gap-1.5 text-center">
          <h2
            className="stagger-item font-display text-[28px] font-bold leading-tight tracking-tight text-foreground"
            style={s(0)}
          >
            Welcome back
          </h2>
          <p className="stagger-item text-sm leading-relaxed text-muted-foreground" style={s(1)}>
            Continue your journey with Ghoomi.
          </p>
        </div>

        <form ref={formRef} noValidate onSubmit={handleSubmit} className="flex flex-col gap-3.5">
          <AuthField
            className="stagger-item"
            style={s(2)}
            {...identifierField}
            invalid={Boolean(error)}
            type="text"
            label="Email, Username or Mobile"
            sizeVariant="large"
            icon={UserRound}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            required
          />

          <div className="stagger-item flex flex-col" style={s(3)}>
            <AuthField
              {...form.field('password')}
              invalid={Boolean(error)}
              type="password"
              label="Password"
              sizeVariant="large"
              icon={Lock}
              autoComplete="current-password"
            />
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm [&_label]:text-sm">
                <Checkbox name="remember" label="Remember me" sizeVariant="large" />
              </div>
              <Link
                href="/forgot-password"
                className="text-sm font-medium text-primary underline-offset-4 transition-colors hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <FormAlert message={error} sizeVariant="large" />
            {needsVerification && (
              <Link
                href="/verify-otp?mode=signup"
                className="mt-2 inline-block text-xs font-semibold text-primary underline-offset-4 hover:underline"
              >
                Enter verification OTP
              </Link>
            )}
          </div>

          <div className="mt-1 flex flex-col gap-2.5">
            <div className="stagger-item" style={s(4)}>
              <PrimaryButton loading={pending} sizeVariant="large">
                Login
              </PrimaryButton>
            </div>
            <div className="stagger-item" style={s(5)}>
              <Divider sizeVariant="large" />
            </div>
            <div className="stagger-item" style={s(6)}>
              <GoogleButton disabled={pending} onClick={handleGoogle} sizeVariant="large" />
            </div>
            <div className="stagger-item" style={s(7)}>
              <EmailButton disabled={pending} onClick={handleContinueWithEmail} sizeVariant="large" />
            </div>
            <div className="stagger-item" style={s(8)}>
              <MobileButton disabled={pending} onClick={handleContinueWithMobile} sizeVariant="large" />
            </div>
          </div>

          <FormStatus message={status} sizeVariant="large" />
        </form>

        <p
          className="stagger-item mt-3 text-center text-sm leading-relaxed text-muted-foreground"
          style={s(9)}
        >
          {"Don't have an account? "}
          <button
            type="button"
            onClick={onSwitch}
            className="font-semibold text-primary underline-offset-4 hover:underline focus-visible:underline"
          >
            Create an account
          </button>
        </p>
      </div>

      {active && otpModalMode === 'email' && (
        <EmailLoginModal
          initialEmail={!emailError(form.values.identifier) ? form.values.identifier.trim().toLowerCase() : ''}
          onClose={() => setOtpModalMode(null)}
          onMfaRequired={() => setOtpModalMode('mfa')}
          onSuccess={(role) => {
            setOtpModalMode(null)
            const okMsg = 'Login successful!'
            setStatus(okMsg)
            showToast({ type: 'success', title: 'Welcome back', message: okMsg })
            router.push(getPostLoginRoute(role))
          }}
        />
      )}

      {active && otpModalMode === 'mobile' && (
        <MobileLoginModal
          initialPhone={isMobileNumber(form.values.identifier) ? form.values.identifier.trim() : ''}
          onClose={() => setOtpModalMode(null)}
          onMfaRequired={() => setOtpModalMode('mfa')}
          onSuccess={(role) => {
            setOtpModalMode(null)
            const okMsg = 'Mobile number verified and signed in successfully.'
            setStatus(okMsg)
            showToast({ type: 'success', title: 'Welcome back', message: okMsg })
            router.push(getPostLoginRoute(role))
          }}
        />
      )}

      {active && otpModalMode === 'mfa' && (
        <MfaChallengeModal
          onClose={() => setOtpModalMode(null)}
          onSuccess={(verifiedUser) => {
            setOtpModalMode(null)
            const okMsg = 'Two-factor authentication verified. Welcome back!'
            setStatus(okMsg)
            showToast({ type: 'success', title: 'Welcome back', message: okMsg })
            router.push(getPostLoginRoute(verifiedUser.role))
          }}
        />
      )}
    </FormShell>
  )
}
