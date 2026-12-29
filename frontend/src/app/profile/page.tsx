'use client'

import { Bell, CheckCircle2, CircleAlert, Loader2, Shield, User } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { GhoomiAppShell } from '@/components/ghoomi/app-shell'
import { useToast } from '@/components/ghoomi/toast-provider'
import type { AuthUser, UserPreferences } from '@/services/auth-api'
import { ghoomiApi, type NotificationRecord } from '@/services/ghoomi-api'

export default function ProfilePage() {
  const { showToast } = useToast()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const savingLock = useRef(false)
  const [user, setUser] = useState<AuthUser | null>(null)
  const [notifications, setNotifications] = useState<NotificationRecord[]>([])
  const [authError, setAuthError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [status, setStatus] = useState<string | null>(null)

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [preferredCity, setPreferredCity] = useState('')
  const [travelStyle, setTravelStyle] = useState<UserPreferences['travelStyle']>('balanced')
  const [emergencyContactName, setEmergencyContactName] = useState('')
  const [emergencyContactPhone, setEmergencyContactPhone] = useState('')

  const hydrateUser = (u: AuthUser) => {
    setUser(u)
    setName(u.name || '')
    setEmail(u.email || '')
    setPhone(u.phone || '')
    setPreferredCity(u.preferences?.preferredCity || '')
    setTravelStyle(u.preferences?.travelStyle || 'balanced')
    setEmergencyContactName(u.preferences?.emergencyContactName || '')
    setEmergencyContactPhone(u.preferences?.emergencyContactPhone || '')
  }

  useEffect(() => {
    let active = true
    Promise.all([ghoomiApi.getProfile(), ghoomiApi.getNotifications().catch(() => ({ success: true as const, notifications: [] }))])
      .then(([profileRes, notifRes]) => {
        if (!active) return
        hydrateUser(profileRes.user)
        setNotifications(notifRes.notifications || [])
        setAuthError(null)
      })
      .catch((err) => {
        if (!active) return
        setUser(null)
        setAuthError(err instanceof Error ? err.message : 'Please register or login first.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (savingLock.current || !user) return
    setError(null)
    setStatus(null)
    if (!name.trim() || !email.trim() || !phone.trim()) {
      const msg = 'Invalid information. Please check your details.'
      setError(msg)
      showToast({ type: 'error', title: 'Check your details', message: msg })
      return
    }
    savingLock.current = true
    setSaving(true)

    try {
      const res = await ghoomiApi.updateProfile({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        preferences: {
          preferredCity: preferredCity.trim(),
          travelStyle,
          emergencyContactName: emergencyContactName.trim(),
          emergencyContactPhone: emergencyContactPhone.trim(),
        },
      })
      hydrateUser(res.user)
      const msg = 'Your profile changes have been saved.'
      setStatus(msg)
      showToast({ type: 'success', title: 'Profile updated', message: msg })
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Something went wrong. Please try again.'
      setError(msg)
      showToast({ type: 'error', title: 'Update failed', message: msg })
    } finally {
      savingLock.current = false
      setSaving(false)
    }
  }

  const markRead = async (id: string) => {
    try {
      await ghoomiApi.markNotificationRead(id)
      setNotifications((prev) => prev.map((n) => (n._id === id ? { ...n, read: true } : n)))
    } catch {
      // Ignore transient mark-read failure
    }
  }

  return (
    <GhoomiAppShell
      title="Your GHOOMI Profile"
      subtitle="Manage your personal details, travel preferences, and emergency contact. Changes update your existing account record in MongoDB."
    >
      {loading ? (
        <div className="flex items-center gap-3 rounded-2xl border border-border bg-card p-8 text-sm text-muted-foreground shadow-sm">
          <Loader2 aria-hidden="true" className="size-5 animate-spin text-primary" />
          Loading your account profile...
        </div>
      ) : !user ? (
        <div className="rounded-2xl border border-border bg-card p-8 shadow-sm">
          <div className="flex items-start gap-3">
            <Shield aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
            <div>
              <h2 className="font-display text-lg font-semibold text-foreground">Authentication required</h2>
              <p className="mt-1 text-sm text-muted-foreground">{authError || 'Please register or login first.'}</p>
              <div className="mt-4 flex flex-wrap gap-3">
                <Link
                  href="/login"
                  className="inline-flex h-10 items-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
                >
                  Go to Login
                </Link>
                <Link
                  href="/signup"
                  className="inline-flex h-10 items-center rounded-full border border-border bg-card px-5 text-sm font-semibold text-foreground hover:border-primary/40"
                >
                  Create Account
                </Link>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <section className="rounded-2xl border border-border bg-card p-6 shadow-sm lg:col-span-2">
            <div className="mb-6 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-4">
              <div className="flex items-center gap-2.5">
                <span className="flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <User aria-hidden="true" className="size-5" />
                </span>
                <div>
                  <h2 className="font-display text-lg font-bold text-foreground">{user.name}</h2>
                  <p className="text-xs text-muted-foreground">
                    Account Type: <span className="font-semibold text-foreground">{user.accountType}</span> · Role:{' '}
                    <span className="font-semibold text-foreground">{user.role}</span>
                  </p>
                </div>
              </div>
              {user.updatedAt && (
                <span className="text-xs text-muted-foreground">
                  Last updated: {new Date(user.updatedAt).toLocaleString()}
                </span>
              )}
            </div>

            <form noValidate onSubmit={handleSubmit} aria-busy={saving} className="space-y-5">
              <fieldset disabled={saving} className="min-w-0 space-y-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-semibold text-foreground">Full Name</span>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value)
                        setError(null)
                        setStatus(null)
                      }}
                      className="recovery-input text-sm"
                    />
                  </label>

                  <label className="block">
                    <span className="mb-1.5 block text-xs font-semibold text-foreground">Email Address</span>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value)
                        setError(null)
                        setStatus(null)
                      }}
                      className="recovery-input text-sm"
                    />
                  </label>

                  <label className="block">
                    <span className="mb-1.5 block text-xs font-semibold text-foreground">Mobile Number</span>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => {
                        setPhone(e.target.value)
                        setError(null)
                        setStatus(null)
                      }}
                      placeholder="+919876543210"
                      className="recovery-input text-sm"
                    />
                  </label>

                  <label className="block">
                    <span className="mb-1.5 block text-xs font-semibold text-foreground">Preferred Departure City</span>
                    <input
                      type="text"
                      value={preferredCity}
                      onChange={(e) => {
                        setPreferredCity(e.target.value)
                        setError(null)
                        setStatus(null)
                      }}
                      placeholder="e.g. New Delhi, Mumbai"
                      className="recovery-input text-sm"
                    />
                  </label>

                  <label className="block">
                    <span className="mb-1.5 block text-xs font-semibold text-foreground">Travel Style</span>
                    <select
                      value={travelStyle}
                      onChange={(e) => {
                        setTravelStyle(e.target.value as UserPreferences['travelStyle'])
                        setError(null)
                        setStatus(null)
                      }}
                      className="recovery-input text-sm"
                    >
                      <option value="balanced">Balanced</option>
                      <option value="relaxed">Relaxed</option>
                      <option value="adventure">Adventure</option>
                      <option value="luxury">Luxury</option>
                      <option value="budget">Budget</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="mb-1.5 block text-xs font-semibold text-foreground">Emergency Contact Name</span>
                    <input
                      type="text"
                      value={emergencyContactName}
                      onChange={(e) => {
                        setEmergencyContactName(e.target.value)
                        setError(null)
                        setStatus(null)
                      }}
                      placeholder="Optional family/friend contact"
                      className="recovery-input text-sm"
                    />
                  </label>

                  <label className="block sm:col-span-2">
                    <span className="mb-1.5 block text-xs font-semibold text-foreground">Emergency Contact Mobile</span>
                    <input
                      type="tel"
                      value={emergencyContactPhone}
                      onChange={(e) => {
                        setEmergencyContactPhone(e.target.value)
                        setError(null)
                        setStatus(null)
                      }}
                      placeholder="Optional 10-digit or +91 mobile number"
                      className="recovery-input text-sm"
                    />
                  </label>
                </div>

                {error && (
                  <p role="alert" className="flex items-center gap-2 rounded-lg border border-destructive/20 bg-destructive/[0.06] px-3 py-2.5 text-xs font-medium text-destructive">
                    <CircleAlert aria-hidden="true" className="size-4 shrink-0" />
                    {error}
                  </p>
                )}

                {status && (
                  <p role="status" className="flex items-center gap-2 rounded-lg border border-teal-200 bg-teal-50 px-3 py-2.5 text-xs font-medium text-teal-800">
                    <CheckCircle2 aria-hidden="true" className="size-4 shrink-0" />
                    {status}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground shadow-[0_8px_20px_-8px_rgb(37_99_235/0.55)] transition hover:bg-primary/90 disabled:opacity-60"
                >
                  {saving && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}
                  {saving ? 'Saving changes...' : 'Save Profile Changes'}
                </button>
              </fieldset>
            </form>
          </section>

          <aside className="rounded-2xl border border-border bg-card p-6 shadow-sm">
            <div className="mb-4 flex items-center gap-2">
              <Bell aria-hidden="true" className="size-4 text-primary" />
              <h2 className="font-display text-base font-bold text-foreground">Notifications</h2>
            </div>
            {notifications.length === 0 ? (
              <p className="text-xs text-muted-foreground">No notifications yet.</p>
            ) : (
              <ul className="space-y-3">
                {notifications.map((n) => (
                  <li
                    key={n._id}
                    className="rounded-xl border border-border bg-muted/40 p-3 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold text-foreground">{n.title}</p>
                      {!n.read && (
                        <button
                          type="button"
                          onClick={() => markRead(n._id)}
                          className="shrink-0 text-[11px] font-semibold text-primary hover:underline"
                        >
                          Mark read
                        </button>
                      )}
                    </div>
                    <p className="mt-1 text-muted-foreground">{n.message}</p>
                  </li>
                ))}
              </ul>
            )}
          </aside>
        </div>
      )}
    </GhoomiAppShell>
  )
}
