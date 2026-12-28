'use client'

import { UserRound, Lock } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { AuthField } from './auth-field'
import {
  Checkbox,
  Divider,
  EmailButton,
  FormAlert,
  FormShell,
  FormStatus,
  GoogleButton,
  PrimaryButton,
  staggerStyle
} from './form-parts'
import { useToast } from '@/components/ghoomi/toast-provider'
import { useFormState } from './use-form-state'
import { loginIdentifierError, normalizeLoginIdentifier } from './validation'
import { authApi } from '@/services/auth-api'
import {
  resolveAuthDestination,
  getAuthDestination
} from '@/lib/auth-navigation'
import { EmailLoginModal } from './email-login-modal'
import { useGoogleAuth } from './use-google-auth'

const FIELDS = ['identifier', 'password'] as const

type Values = Record<(typeof FIELDS)[number], string>

// =========================================
// USERNAME AND MOBILE NUMBER VALIDATION
// =========================================

function validate(values: Values) {
  const errors: Partial<Values> = {}
  const message = loginIdentifierError(values.identifier)
  if (message) errors.identifier = message

  if (!values.password) {
    errors.password = 'Password is required'
  }

  return errors
}

export function LoginForm({
  active,
  onSwitch,
  className
}: {
  active: boolean
  onSwitch: () => void
  className?: string
}) {
  const router = useRouter()
  const { showToast } = useToast()

  const [error, setError] = useState<string | null>(null)
  const [status, setStatus] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [emailModalOpen, setEmailModalOpen] = useState(false)

  const form = useFormState(FIELDS, validate, () => {
    setError(null)
    setStatus(null)
  })

  const s = (i: number) => staggerStyle(i, 1)

  const identifierField = form.field('identifier')

  // =========================================
  // USERNAME OR MOBILE PASSWORD LOGIN
  // =========================================

  const handleSubmit = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault()

    if (pending) return

    const element = event.currentTarget

    setStatus(null)

    if (!form.submit()) {
      showToast({
        type: 'error',
        title: 'Check your details',
        message:
          'Please enter valid login details and password.'
      })

      requestAnimationFrame(() =>
        element
          .querySelector<HTMLInputElement>(
            '[aria-invalid="true"]'
          )
          ?.focus()
      )

      return
    }

    setPending(true)
    setError(null)

    try {
      const response = await authApi.loginWithIdentifier({
        identifier: normalizeLoginIdentifier(form.values.identifier),
        password: form.values.password,
        rememberMe: Boolean(
          element.querySelector<HTMLInputElement>(
            '[name="remember"]'
          )?.checked
        )
      })

      // Verify the authenticated backend session
      // and determine the destination using the actual account role.

      const { destination } = await resolveAuthDestination()

      const msg = response.message || 'Login successful!'

      setStatus(msg)

      showToast({
        type: 'success',
        title: 'Welcome back',
        message: msg
      })

      // Navigate according to the verified account role.
      router.replace(destination)

    } catch (e) {
      const msg =
        e instanceof Error
          ? e.message
          : 'Unable to sign in.'

      setError(msg)

      showToast({
        type: 'error',
        title: 'Login failed',
        message: msg
      })

    } finally {
      setPending(false)
    }
  }

  // =========================================
  // GOOGLE AUTHENTICATION POPUP
  // =========================================

  const handleGoogle = useGoogleAuth({
    active,
    pending,
    setPending,
    setError,
    setStatus
  })

  // =========================================
  // UPDATED LOGIN PAGE UI
  // =========================================

  return (
    <FormShell
      active={active}
      className={className}
      sizeVariant="large"
    >

      {/* GLASS LOGIN CONTAINER */}

      <div
        className="
    ghoomi-login-glass
    relative
    w-full
    rounded-[22px]
    border
    border-slate-300/60
    bg-gradient-to-br
    from-white/75
    via-slate-50/40
    to-blue-50/30
    p-5
    sm:p-6
    backdrop-blur-2xl
    shadow-[0_8px_32px_rgba(15,23,42,0.08),inset_0_1px_1px_rgba(255,255,255,0.95),inset_0_-1px_3px_rgba(148,163,184,0.12)]
  "
      >

        {/* WELCOME HEADING */}

        <div className="mb-5 flex flex-col gap-1.5">

          <h2
            className="
              stagger-item
              font-display
              text-[28px]
              font-bold
              leading-tight
              tracking-tight
              text-foreground
            "
            style={s(0)}
          >
            Welcome back
          </h2>

          <p
            className="
              stagger-item
              text-sm
              leading-relaxed
              text-muted-foreground
            "
            style={s(1)}
          >
            Continue your journey with Ghoomi.
          </p>

        </div>

        {/* LOGIN FORM */}

        <form
          noValidate
          onSubmit={handleSubmit}
          className="flex flex-col gap-4"
        >

          {/* USERNAME OR MOBILE NUMBER */}

          <AuthField
            className="stagger-item"
            style={s(2)}
            {...identifierField}
            invalid={Boolean(error)}
            type="text"
            label="Username or Mobile Number"
            autoCapitalize="none"
            spellCheck={false}
            sizeVariant="large"
            icon={UserRound}
            autoComplete="username"
            required
          />

          {/* PASSWORD FIELD */}

          <div
            className="stagger-item flex flex-col"
            style={s(3)}
          >

            <AuthField
              {...form.field('password')}
              invalid={Boolean(error)}
              type="password"
              label="Password"
              sizeVariant="large"
              icon={Lock}
              autoComplete="current-password"
            />

            {/* REMEMBER ME AND FORGOT PASSWORD */}

            <div
              className="
                mt-3
                flex
                flex-wrap
                items-center
                justify-between
                gap-3
              "
            >

              <div
                className="
                  text-sm
                  [&_label]:text-sm
                "
              >
                <Checkbox
                  name="remember"
                  label="Remember me"
                  sizeVariant="large"
                />
              </div>

              <Link
                href="/forgot-password"
                className="
                  text-sm
                  font-medium
                  text-primary
                  transition-colors
                  hover:underline
                  underline-offset-4
                "
              >
                Forgot password?
              </Link>

            </div>

            <FormAlert message={error} sizeVariant="large" />

          </div>

          {/* AUTHENTICATION BUTTONS */}

          <div className="mt-1 flex flex-col gap-2.5">

            {/* LOGIN BUTTON */}

            <div
              className="
                stagger-item
              "
              style={s(4)}
            >

              <PrimaryButton loading={pending} sizeVariant="large">
                Login
              </PrimaryButton>

            </div>

            {/* DIVIDER */}

            <div
              className="stagger-item"
              style={s(5)}
            >
              <Divider sizeVariant="large" />
            </div>

            {/* CONTINUE WITH GMAIL */}

            <div
              className="
                stagger-item
              "
              style={s(6)}
            >

              <GoogleButton
                disabled={pending}
                onClick={handleGoogle}
                sizeVariant="large"
              />

            </div>

            {/* CONTINUE WITH EMAIL */}

            <div
              className="
                stagger-item
              "
              style={s(7)}
            >

              <EmailButton
                disabled={pending}
                sizeVariant="large"
                onClick={() => {
                  if (pending) return

                  setError(null)
                  setStatus(null)
                  setEmailModalOpen(true)
                }}
              />

            </div>

          </div>

          <FormStatus message={status} sizeVariant="large" />

        </form>

        {/* CREATE ACCOUNT */}

        <p
          className="
            stagger-item
            mt-3
            text-center
            text-sm
            leading-relaxed
            text-muted-foreground
          "
          style={s(8)}
        >

          {"Don't have an account? "}

          <button
            type="button"
            onClick={onSwitch}
            className="
              font-semibold
              text-primary
              underline-offset-4
              hover:underline
              focus-visible:underline
            "
          >
            Create an account
          </button>

        </p>

      </div>

      {/* EXISTING EMAIL OTP POPUP */}

      {active && emailModalOpen && (
        <EmailLoginModal
          initialEmail=""
          onClose={() => setEmailModalOpen(false)}
          onSuccess={(user) => {
            // Determine destination using the verified backend role.
            const destination = getAuthDestination(user)

            setEmailModalOpen(false)

            showToast({
              type: 'success',
              title: 'Welcome back',
              message: 'Email login successful.'
            })

            router.replace(destination)
          }}
        />
      )}


    </FormShell>
  )
}