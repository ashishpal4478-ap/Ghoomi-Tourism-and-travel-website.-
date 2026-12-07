
'use client'

import { Building2, IdCard, Lock, Mail, MapPin, Phone, ShieldCheck, User } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useId, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { AuthField } from './auth-field'
import { CATEGORIES, CategoryPicker, type CategoryId } from './category-picker'
import {
  Collapsible,
  Divider,
  EmailButton,
  FormAlert,
  FormShell,
  FormStatus,
  GoogleButton,
  PrimaryButton,
  staggerStyle,
} from './form-parts'
import { PasswordStrength } from './password-strength'
import { RoleSelector, type Role } from './role-selector'
import { useToast } from '@/components/ghoomi/toast-provider'
import { useFormState } from './use-form-state'
import { emailError, normalizeUsername, passwordError, phoneError, usernameError } from './validation'
import { authApi, AuthApiError, getPostLoginRoute } from '@/services/auth-api'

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
  const formRef = useRef<HTMLFormElement>(null)
  const [role, setRole] = useState<Role>('user')
  const [adminStep, setAdminStep] = useState<AdminStep>('category')
  const [slideDirection, setSlideDirection] = useState<SlideDirection>('forward')
  const [categories, setCategories] = useState<CategoryId[]>([])

  const [businessName, setBusinessName] = useState('')
  const [businessType, setBusinessType] = useState('')
  const [businessCity, setBusinessCity] = useState('')

  const [passwordFocused, setPasswordFocused] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  const form = useFormState(FIELDS, validate, () => {
    setStatus(null)
    setError(null)
  })

  const strengthId = useId()
  const usernameHintId = useId()
  const [availability, setAvailability] = useState<Availability | null>(null)
  const normalizedUsername = normalizeUsername(form.values.username)
  const validUsername = !usernameError(form.values.username)
  const currentAvailability = availability?.username === normalizedUsername ? availability.status : undefined

  useEffect(() => {
    if (!active || !validUsername) return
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
  }, [active, validUsername, normalizedUsername])

  const usernameTaken = validUsername && currentAvailability === 'taken'
  const usernameAvailable = validUsername && currentAvailability === 'available'
  const usernameHint = !validUsername
    ? '4-20 letters, numbers, underscores or dots.'
    : usernameTaken
      ? 'This username is already taken.'
      : usernameAvailable
        ? 'Username available.'
        : currentAvailability === 'checking'
          ? 'Checking username availability...'
          : 'Will be checked during registration.'

  const s = (i: number) => staggerStyle(i, -1)
  const isAdmin = role === 'admin'
  const selectedCategory = categories[0] ?? null
  const fields = selectedCategory ? getBusinessFields(selectedCategory) : null
  const categoryTitle = CATEGORIES.find(
    (category) => category.id === selectedCategory
  )?.title

  const animationClass =
    slideDirection === 'back' ? 'admin-step-back' : 'admin-step-forward'

  const swapDir = {
    ['--dir' as string]: isAdmin ? 1 : -1,
  } as CSSProperties

  const changeRole = (next: Role) => {
    if (next === role || pending) return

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
    if (usernameTaken) {
      setError('This username is already taken. Please choose another.')
      return
    }

    setSlideDirection('forward')
    setAdminStep('business')
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (pending) return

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

    if (usernameTaken) {
      const msg = 'This username is already taken. Please choose another.'
      setError(msg)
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

    setPending(true)

    try {
      // Business registration creates a partner application.
      // It does not grant privileged administrator permissions.
      const response = await authApi.register({
        name: form.values.name.trim(),
        username: normalizedUsername,
        email: form.values.email.trim().toLowerCase(),
        phone: `+91${form.values.phone.trim()}`,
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
      })

      const msg = response.message || 'Account created. Please check your email for the 6-digit verification code.'
      setStatus(msg)
      if (response.requiresVerification) {
        const registeredEmail = form.values.email.trim().toLowerCase()
        const cooldown = Number.isFinite(response.retryAfterSeconds)
          ? Math.max(0, Number(response.retryAfterSeconds))
          : 60
        if (typeof window !== 'undefined') {
          sessionStorage.setItem('ghoomi-signup-email', registeredEmail)
          sessionStorage.setItem('ghoomi-signup-resend-until', String(Date.now() + cooldown * 1000))
        }
        showToast({ type: 'success', title: 'Verify your email', message: msg })
        router.push('/verify-otp?mode=signup')
      } else {
        showToast({ type: 'success', title: 'Account created', message: msg })
        router.push(getPostLoginRoute(response.user?.role))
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
        : e instanceof Error
          ? e.message
          : 'Unable to create account.'
      setError(msg)
      showToast({ type: 'error', title: 'Registration failed', message: msg })
    } finally {
      setPending(false)
    }
  }

  const handleGoogle = async () => {
    if (pending) return

    setPending(true)
    setError(null)

    try {
      await authApi.startGoogleAuth()
    } catch (e) {
      const msg =
        e instanceof Error
          ? e.message
          : 'Google authentication is unavailable.'
      setError(msg)
      showToast({ type: 'error', title: 'Google Sign-In', message: msg })
      setPending(false)
    }
  }

  return (
    <FormShell active={active} className={className}>
      <div className="mb-4 flex flex-col gap-2">
        <h2
          className="stagger-item font-display text-3xl font-bold text-foreground"
          style={s(0)}
        >
          Create your account
        </h2>

        <div className="stagger-item overflow-hidden" style={s(1)}>
          <p
            key={role}
            className="mode-swap text-sm text-muted-foreground"
            style={swapDir}
          >
            {isAdmin
              ? 'Request a business partnership and welcome travellers.'
              : 'Start planning better journeys with Ghoomi.'}
          </p>
        </div>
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
          ref={formRef}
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
                icon={IdCard}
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
                  aria-describedby={usernameHintId}
                  disabled={pending}
                  valid={usernameAvailable}
                  invalid={usernameTaken}
                  required
                />
                <p
                  id={usernameHintId}
                  role="status"
                  aria-live="polite"
                  className={`mt-1 text-xs ${usernameTaken ? 'text-destructive' : usernameAvailable ? 'text-secondary' : 'text-muted-foreground'}`}
                >
                  {usernameHint}
                </p>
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
                  onFocus={() => setPasswordFocused(true)}
                  onBlur={() => {
                    setPasswordFocused(false)
                    form.field('password').onBlur()
                  }}
                  aria-describedby={strengthId}
                  type="password"
                  label="Password"
                  icon={Lock}
                  autoComplete="new-password"
                />

                <Collapsible
                  open={passwordFocused || form.values.password.length > 0}
                >
                  <PasswordStrength
                    id={strengthId}
                    password={form.values.password}
                    className="pt-2"
                  />
                </Collapsible>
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
                <PrimaryButton loading={pending}>
                  Create Account
                </PrimaryButton>
              </div>

              <div className="stagger-item" style={s(8)}>
                <Divider />
              </div>

              <div className="stagger-item" style={s(9)}>
                <GoogleButton
                  disabled={pending}
                  onClick={handleGoogle}
                />
              </div>

              <div className="stagger-item" style={s(10)}>
                <EmailButton
                  disabled={pending}
                  onClick={() => {
                    setError(null)
                    const emailInput = formRef.current?.querySelector<HTMLInputElement>('input[name="email"]')
                    emailInput?.scrollIntoView({ behavior: 'smooth', block: 'center' })
                    emailInput?.focus({ preventScroll: true })
                    setStatus('Complete your email, phone and password above to create an account.')
                  }}
                />
              </div>
            </div>
          )}

          <FormAlert message={error} />
          <FormStatus message={status} />
        </form>
      )}

      <p
        className="stagger-item mt-2 text-center text-sm text-muted-foreground"
        style={s(11)}
      >
        {'Already have an account? '}
        <button
          type="button"
          onClick={onSwitch}
          className="font-semibold text-primary underline-offset-4 hover:underline focus-visible:underline"
        >
          Login
        </button>
      </p>
    </FormShell>
  )
}
