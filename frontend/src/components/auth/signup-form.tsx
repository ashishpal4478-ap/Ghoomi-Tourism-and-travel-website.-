'use client'

import { Building2, Lock, Mail, MapPin, Phone, ShieldCheck, User } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useId, useState, type FormEvent } from 'react'
import { AuthField } from './auth-field'
import { CATEGORIES, CategoryPicker, type CategoryId } from './category-picker'
import {
  Divider,
  EmailButton,
  GoogleButton,
  FormAlert,
  FormShell,
  FormStatus,
  PrimaryButton,
  staggerStyle,
} from './form-parts'
import { RoleSelector, type Role } from './role-selector'
import { useToast } from '@/components/ghoomi/toast-provider'
import { useFormState } from './use-form-state'
import { emailError, passwordError, usernameError, phoneError, normalizeUsername, normalizeMobileNumber } from './validation'
import { authApi, AuthApiError, isUsernameAuthEnabled, type UsernameRegistrationInput } from '@/services/auth-api'
import { resolveAuthDestination, getAuthDestination } from '@/lib/auth-navigation'
import { useGoogleAuth } from './use-google-auth'
import { EmailLoginModal } from './email-login-modal'

type Availability = { username: string; status: 'checking' | 'available' | 'taken' | 'unavailable' }

const FIELDS = ['name', 'username', 'email', 'phone', 'password', 'confirm'] as const
type Values = Record<(typeof FIELDS)[number], string>
type AdminStep = 'category' | 'account' | 'business'
type SlideDirection = 'forward' | 'back'

function validate(values: Values) {
  const errors: Partial<Values> = {}

  if (!values.name.trim()) errors.name = 'Name is required'

  errors.username = usernameError(values.username)
  errors.email = emailError(values.email)
  errors.phone = phoneError(values.phone)

  errors.password = passwordError(values.password)

  if (!values.confirm) errors.confirm = 'Confirm password is required'
  else if (values.confirm !== values.password) {
    errors.confirm = 'Passwords do not match'
  }

  return errors
}

function getBusinessFields(category: CategoryId) {
  if (category === 'hotels') {
    return { name: 'Hotel / Property Name', type: 'Property Type' }
  }

  if (category === 'restaurants') {
    return { name: 'Restaurant Name', type: 'Cuisine Type' }
  }

  return { name: 'Tour Company Name', type: 'Tour Service Type' }
}

export function SignupForm({
  active,
  onSwitch,
  className,
}: {
  active: boolean
  onSwitch: () => void
  className?: string
}) {
  const router = useRouter()
  const { showToast } = useToast()
  const [role, setRole] = useState<Role>('user')
  const [adminStep, setAdminStep] = useState<AdminStep>('category')
  const [slideDirection, setSlideDirection] = useState<SlideDirection>('forward')
  const [categories, setCategories] = useState<CategoryId[]>([])

  const [businessName, setBusinessName] = useState('')
  const [businessType, setBusinessType] = useState('')
  const [businessCity, setBusinessCity] = useState('')

  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [socialPending, setSocialPending] = useState(false)
  const [emailModalOpen, setEmailModalOpen] = useState(false)

  const form = useFormState(FIELDS, validate, () => {
    setStatus(null)
    setError(null)
  })

  const [availability, setAvailability] = useState<Availability | null>(null)
  const usernameAuthEnabled = isUsernameAuthEnabled()
  const normalizedUsername = normalizeUsername(form.values.username)
  const validUsername = !usernameError(form.values.username)
  const currentAvailability = availability?.username === normalizedUsername
    ? availability.status
    : undefined

  // Debounce checks and cancel stale requests when the field or page changes.
  useEffect(() => {
    if (!active || !usernameAuthEnabled || !validUsername) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      setAvailability({ username: normalizedUsername, status: 'checking' })
      try {
        const result = await authApi.checkUsernameAvailability(normalizedUsername, controller.signal)
        if (!controller.signal.aborted) {
          setAvailability({ username: normalizedUsername, status: result.available ? 'available' : 'taken' })
        }
      } catch {
        if (!controller.signal.aborted) {
          setAvailability({ username: normalizedUsername, status: 'unavailable' })
        }
      }
    }, 450)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [active, usernameAuthEnabled, validUsername, normalizedUsername])

  const usernameTaken = usernameAuthEnabled && validUsername && currentAvailability === 'taken'
  const usernameAvailable = usernameAuthEnabled && validUsername && currentAvailability === 'available'
  const usernameHint = !validUsername
    ? ''
    : !usernameAuthEnabled
      ? 'Availability check is not enabled yet.'
      : usernameTaken
        ? 'This username is already taken.'
        : usernameAvailable
          ? 'Username available.'
          : currentAvailability === 'unavailable'
            ? 'Could not check availability. Registration will verify it.'
            : 'Checking username availability…'

  const usernameHintId = useId()
  const s = (i: number) => staggerStyle(i, -1)
  const isAdmin = role === 'admin'
  const authBusy = pending || socialPending || emailModalOpen
  const handleGoogle = useGoogleAuth({
    active: active && !isAdmin,
    pending: authBusy,
    setPending: setSocialPending,
    setError,
    setStatus,
  })
  const selectedCategory = categories[0] ?? null
  const fields = selectedCategory ? getBusinessFields(selectedCategory) : null
  const categoryTitle = CATEGORIES.find(
    (category) => category.id === selectedCategory
  )?.title

  const animationClass =
    slideDirection === 'back' ? 'admin-step-back' : 'admin-step-forward'

  const changeRole = (next: Role) => {
    if (next === role || authBusy) return

    setRole(next)
    setAdminStep('category')
    setSlideDirection('forward')
    setStatus(null)
    setError(null)
  }

  // Selecting a business category automatically opens account details.
  const chooseCategory = (id: CategoryId) => {
    setCategories([id])
    setBusinessName('')
    setBusinessType('')
    setBusinessCity('')
    setError(null)
    setSlideDirection('forward')
    setAdminStep('account')
  }

  const previousStep = (step: AdminStep) => {
    setError(null)
    setStatus(null)
    setSlideDirection('back')
    setAdminStep(step)
  }

  const continueToBusiness = () => {
    setError(null)
    setStatus(null)

    if (!form.submit()) return
    if (usernameTaken) return

    setSlideDirection('forward')
    setAdminStep('business')
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (authBusy) return

    setError(null)
    setStatus(null)

    if (isAdmin && (adminStep !== 'business' || !selectedCategory)) {
      const msg = 'Please choose a business category before registering.'
      setError(msg)
      showToast({ type: 'error', title: 'Missing step', message: msg })
      return
    }

    if (!form.submit()) {
      showToast({ type: 'error', title: 'Check your details', message: 'Invalid information. Please check your details.' })
      if (isAdmin) {
        setSlideDirection('back')
        setAdminStep('account')
      }
      return
    }

    if (
      isAdmin &&
      (!businessName.trim() || !businessType.trim() || !businessCity.trim())
    ) {
      const msg = 'Please complete all business details.'
      setError(msg)
      showToast({ type: 'error', title: 'Incomplete form', message: msg })
      return
    }

    // Do not create an account whose chosen username might be discarded.
    if (!usernameAuthEnabled) {
      const msg = 'Username registration is not connected yet. Please wait until the authentication service is updated.'
      setError(msg)
      showToast({ type: 'error', title: 'Registration not ready', message: msg })
      return
    }

    if (usernameTaken) {
      setError('This username is already taken. Please choose another.')
      if (isAdmin) {
        setSlideDirection('back')
        setAdminStep('account')
      }
      return
    }

    setPending(true)

    try {
      // Business registration creates a partner application.
      // It does not grant privileged administrator permissions.
      const registrationInput: UsernameRegistrationInput = {
        name: form.values.name.trim(),
        username: normalizedUsername,
        email: form.values.email.trim().toLowerCase(),
        phone: normalizeMobileNumber(form.values.phone),
        password: form.values.password,
        accountType: isAdmin ? 'partner_application' : 'traveller',

        ...(isAdmin
          ? {
            businessCategories: categories,
            businessDetails: {
              businessName: businessName.trim(),
              businessType: businessType.trim(),
              city: businessCity.trim(),
            },
          }
          : {}),
      }
      const response = await authApi.registerWithUsername(registrationInput)

      if (response.user?.username !== registrationInput.username) {
        throw new AuthApiError(
          'The server did not confirm your username. Please contact support before retrying registration.',
          502
        )
      }

      const msg = response.message || 'Registration successful!'

      // Registration has succeeded.
      setStatus(msg)

      showToast({
        type: 'success',
        title: 'Account created',
        message: msg
      })

      // Verify the backend session separately.
      // Registration success does not necessarily mean
      // that an authenticated session has been created.

      try {
        const { destination } = await resolveAuthDestination()

        router.replace(destination)

      } catch {
        // Account creation succeeded, but the session
        // could not be verified. Do not repeat registration.

        showToast({
          type: 'error',
          title: 'Session not verified',
          message: 'Your account has been created. Please log in to continue.'
        })

        router.replace('/login')
      }
    } catch (e) {
      const duplicate = e instanceof AuthApiError && e.code === 'USERNAME_TAKEN'
      if (duplicate) {
        setAvailability({ username: normalizedUsername, status: 'taken' })
        if (isAdmin) {
          setSlideDirection('back')
          setAdminStep('account')
        }
      }
      const msg = duplicate
        ? 'This username is already taken. Please choose another.'
        : e instanceof Error ? e.message : 'Unable to create account.'
      setError(msg)
      showToast({ type: 'error', title: 'Registration failed', message: msg })
    } finally {
      setPending(false)
    }
  }

  return (
    <FormShell active={active} className={className}>
      {/* GLASS SIGNUP CONTAINER */}
      <div
        className="
    ghoomi-signup-glass
    relative
    w-full
    rounded-[22px]
    border
    border-slate-300/60
    bg-gradient-to-br
    from-white/75
    via-slate-50/40
    to-blue-50/30
    p-4
    sm:p-5
    backdrop-blur-2xl
    shadow-[0_8px_32px_rgba(15,23,42,0.08),inset_0_1px_1px_rgba(255,255,255,0.95),inset_0_-1px_3px_rgba(148,163,184,0.12)]
  "
      >
        <div className="mb-5 flex flex-col gap-2">
          <h2
            className="stagger-item font-display text-[26px] font-bold text-foreground"
            style={s(0)}
          >
            Create your account
          </h2>
        </div>

        <div className="stagger-item mb-3" style={s(2)}>
          <RoleSelector value={role} onChange={changeRole} />
        </div>

        {/* STEP 1 — BUSINESS CATEGORY */}
        {isAdmin && adminStep === 'category' && (
          <div className="stagger-item" style={s(3)}>
            <div key="category" className={`${animationClass} space-y-3`}>
              <p className="text-xs font-medium text-primary">
                Step 1 of 3 · Choose a business category
              </p>
              <p className="text-xs text-muted-foreground">
                Select Hotels, Restaurants, or Tours to continue.
              </p>
              <CategoryPicker
                selected={categories}
                onToggle={chooseCategory}
              />
            </div>
          </div>
        )}

        {(!isAdmin || adminStep !== 'category') && (
          <form
            noValidate
            onSubmit={handleSubmit}
            className="stagger-item flex flex-col gap-3"
            style={s(3)}
          >
            {/* USER SIGNUP / ADMIN STEP 2 */}
            {(!isAdmin || adminStep === 'account') && (
              <div
                key="account"
                className={`${isAdmin ? animationClass : ''} space-y-3`}
              >
                {isAdmin && (
                  <p className="text-xs font-medium text-primary">
                    Step 2 of 3 · {categoryTitle} · Account details
                  </p>
                )}

                <AuthField
                  className="stagger-item"
                  style={s(3)}
                  {...form.field('name')}
                  label="Full Name"
                  autoComplete="name"
                />

                <div className="stagger-item" style={s(4)}>
                  <AuthField
                    {...form.field('username')}
                    onChange={(event) => {
                      if (normalizeUsername(event.target.value) !== normalizedUsername) setAvailability(null)
                      form.field('username').onChange(event)
                    }}
                    label="Username"
                    icon={User}
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    maxLength={20}
                    aria-describedby={usernameHint ? usernameHintId : undefined}
                    disabled={authBusy}
                    valid={usernameAvailable}
                    invalid={usernameTaken}
                    required
                  />
                  {usernameHint && (
                    <p
                      id={usernameHintId}
                      role="status"
                      aria-live="polite"
                      className={`mt-1 text-xs ${usernameTaken ? 'text-destructive' : usernameAvailable ? 'text-secondary' : 'text-muted-foreground'}`}
                    >
                      {usernameHint}
                    </p>
                  )}
                </div>

                <AuthField
                  className="stagger-item"
                  style={s(4)}
                  {...form.field('email')}
                  type="email"
                  label="Email Address"
                  icon={Mail}
                  autoComplete="email"
                  required
                />
                <AuthField
                  className="stagger-item"
                  style={s(5)}
                  {...form.field('phone')}
                  type="tel"
                  label="Phone Number"
                  icon={Phone}
                  autoComplete="tel"
                />

                <div className="stagger-item" style={s(5)}>
                  <AuthField
                    {...form.field('password')}
                    type="password"
                    label="Password"
                    icon={Lock}
                    autoComplete="new-password"
                  />
                </div>

                <AuthField
                  className="stagger-item"
                  style={s(6)}
                  {...form.field('confirm')}
                  type="password"
                  label="Confirm Password"
                  icon={ShieldCheck}
                  autoComplete="new-password"
                />
              </div>
            )}

            {/* ADMIN STEP 3 — BUSINESS DETAILS */}
            {isAdmin && adminStep === 'business' && selectedCategory && fields && (
              <div key="business" className={`${animationClass} space-y-3`}>
                <p className="text-xs font-medium text-primary">
                  Step 3 of 3 · {categoryTitle} · Business details
                </p>

                <AuthField
                  name="businessName"
                  label={fields.name}
                  icon={Building2}
                  value={businessName}
                  required
                  onChange={(e) => {
                    setBusinessName(e.target.value)
                    setError(null)
                  }}
                />

                <AuthField
                  name="businessType"
                  label={fields.type}
                  icon={Building2}
                  value={businessType}
                  required
                  onChange={(e) => {
                    setBusinessType(e.target.value)
                    setError(null)
                  }}
                />

                <AuthField
                  name="businessCity"
                  label="City"
                  icon={MapPin}
                  value={businessCity}
                  required
                  autoComplete="address-level2"
                  onChange={(e) => {
                    setBusinessCity(e.target.value)
                    setError(null)
                  }}
                />

                <button
                  type="button"
                  onClick={() => previousStep('account')}
                  className="text-sm font-medium text-primary hover:underline"
                >
                  Back to Account Details
                </button>
              </div>
            )}

            {/* WIZARD NAVIGATION */}
            {isAdmin && adminStep === 'account' ? (
              <div className="flex flex-col gap-2 pt-2">
                <button
                  type="button"
                  onClick={continueToBusiness}
                  className="h-11 w-full rounded-full bg-primary text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90"
                >
                  Continue to Business Details
                </button>

                <button
                  type="button"
                  onClick={() => previousStep('category')}
                  className="text-sm font-medium text-primary hover:underline"
                >
                  Back to Categories
                </button>
              </div>
            ) : (
              <div className="mt-2 flex flex-col gap-3">
                <div className="stagger-item" style={s(7)}>
                  <PrimaryButton loading={pending || socialPending}>
                    Create Account
                  </PrimaryButton>
                </div>
              </div>
            )}

            {error && <FormAlert message={error} />}
            {status && <FormStatus message={status} />}
          </form>
        )}

        {!isAdmin && (
          <div className="stagger-item mt-4 flex flex-col gap-3" style={s(9)}>
            <Divider sizeVariant="large" />
            <GoogleButton
              onClick={handleGoogle}
              disabled={authBusy}
              sizeVariant="large"
            />
            <EmailButton
              disabled={authBusy}
              sizeVariant="large"
              onClick={() => {
                if (authBusy) return
                setError(null)
                setStatus(null)
                setEmailModalOpen(true)
              }}
            />
          </div>
        )}

        <p
          className="stagger-item mt-3 text-center text-sm text-muted-foreground"
          style={s(11)}
        >
          {'Already have an account? '}
          <button
            type="button"
            onClick={onSwitch}
            disabled={authBusy}
            className="font-semibold text-primary underline-offset-4 hover:underline focus-visible:underline"
          >
            Login
          </button>
        </p>
      </div>

      {active && !isAdmin && emailModalOpen && (
        <EmailLoginModal
          initialEmail={form.values.email}
          onClose={() => setEmailModalOpen(false)}
          onSuccess={(user) => {
            const destination = getAuthDestination(user)
            setEmailModalOpen(false)
            showToast({
              type: 'success',
              title: 'Authentication successful',
              message: 'Welcome to GHOOMI.',
            })
            router.replace(destination)
          }}
        />
      )}
    </FormShell>
  )
}
