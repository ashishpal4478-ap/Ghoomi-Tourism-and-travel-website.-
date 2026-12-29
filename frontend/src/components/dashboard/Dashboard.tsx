'use client'

import { useEffect, useState, useRef, useCallback, type FormEvent, type ReactNode } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  Sparkles,
  Plane,
  TrainFront,
  BusFront,
  CarFront,
  Hotel,
  Utensils,
  MapPin,
  CalendarDays,
  Users,
  Luggage,
  Bell,
  Ticket,
  ShieldCheck,
  Headset,
  ArrowRight,
  Plus,
  Search,
  Loader2,
  RefreshCw
} from 'lucide-react'

import { authApi, AuthApiError, type AuthUser } from '@/services/auth-api'
import {
  ghoomiApi,
  type ProfileCompletionInput,
  type BookingRecord,
  type NotificationRecord,
  type TravelPackage
} from '@/services/ghoomi-api'

import DashboardHeader from './DashboardHeader'
import DashboardSidebar from './DashboardSidebar'
import {
  SectionSkeleton,
  EmptyState,
  ErrorState,
  SessionExpiredState,
  IncompleteProfileState,
  FirstTimeUserState,
  OfflineState,
} from './DashboardStates'
import {
  getMissingProfileFields,
  isProfileComplete,
} from '@/lib/auth-navigation'

import { CompleteProfileModal } from '@/components/auth/complete-profile-modal'
import s from './dashboard.module.css'
import { signOut, LOGOUT_REDIRECT } from '@/lib/auth-session'

const REQUEST_TIMEOUT = 15000

function requestDeadline() {
  const controller = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => { timedOut = true; controller.abort() }, REQUEST_TIMEOUT)
  return { signal: controller.signal, timedOut: () => timedOut, finish: () => clearTimeout(timer), cancel: () => { clearTimeout(timer); controller.abort() } }
}

type Data<T> = {
  state: 'loading' | 'ready' | 'error'
  items: T[]
  refreshing?: boolean
  refreshError?: string
}

const initial = <T,>(): Data<T> => ({
  state: 'loading',
  items: []
})

const quick = [
  ['Plan with AI', Sparkles, '#planner'],
  ['Flights', Plane, '#transport'],
  ['Trains', TrainFront, '#transport'],
  ['Buses', BusFront, '#transport'],
  ['Cabs', CarFront, '#transport'],
  ['Hotels', Hotel, '#stays'],
  ['Food & Activities', Utensils, '#food']
] as const

function Notice({ children }: { children: ReactNode }) {
  return <div className={s.notice}>{children}</div>
}

function dateText(v: string) {
  const d = new Date(v)

  return Number.isNaN(d.getTime())
    ? v
    : d.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    })
}

function money(v: number) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0
  }).format(v)
}

export default function Dashboard({
  preview = false
}: {
  preview?: boolean
}) {

  const router = useRouter()
  const sessionValid = useRef(false)

  const [user, setUser] = useState<AuthUser | null>(null)

  const [session, setSession] = useState<
    'loading' | 'ready' | 'error' | 'expired'
  >('loading')

  const [showOnboarding, setShowOnboarding] = useState(false)

  const [profileModalOpen, setProfileModalOpen] = useState(false)

  const [retry, setRetry] = useState(0)
  const [bookingsRetry, setBookingsRetry] = useState(0)
  const [notificationsRetry, setNotificationsRetry] = useState(0)
  const [packagesRetry, setPackagesRetry] = useState(0)

  // Sidebar remains closed by default.
  const [menu, setMenu] = useState(false)

  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [query, setQuery] = useState('')
  const [destination, setDestination] = useState('')
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [travellers, setTravellers] = useState('1')
  const [planMessage, setPlanMessage] = useState('')
  const [category, setCategory] = useState('all')

  const [bookings, setBookings] =
    useState(initial<BookingRecord>)

  const [notifications, setNotifications] =
    useState(initial<NotificationRecord>)

  const [packages, setPackages] =
    useState(initial<TravelPackage>)

  const [marking, setMarking] = useState(false)
  const [isOffline, setIsOffline] = useState(false)
  const [reconnecting, setReconnecting] = useState(false)
  const [lastSynced, setLastSynced] = useState<number | null>(null)
  const offlineRef = useRef(false)
  const reconnectLock = useRef(false)
  const readOnly = isOffline || reconnecting

  useEffect(() => {
    if (preview) return
    const offline = () => {
      offlineRef.current = true
      setIsOffline(true)
      setProfileModalOpen(false)
      setMenu(false)
    }
    const online = () => {
      // Keep read-only mode until authentication is verified.
      if (offlineRef.current) setRetry(v => v + 1)
    }
    if (!navigator.onLine) offline()
    window.addEventListener('offline', offline)
    window.addEventListener('online', online)
    return () => {
      window.removeEventListener('offline', offline)
      window.removeEventListener('online', online)
    }
  }, [preview])

  // ==========================================
  // NEW: CLOSE SIDEBAR USING ESCAPE KEY
  // ==========================================

  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenu(false)
      }
    }

    window.addEventListener('keydown', handleEscape)

    return () => {
      window.removeEventListener('keydown', handleEscape)
    }
  }, [])

  // ==========================================
  // EXISTING AUTHENTICATION AND DATA LOADING
  // ==========================================

  useEffect(() => {
    if (preview) return

    let alive = true

    if (!navigator.onLine) return
    const previouslyVerified = sessionValid.current
    if (previouslyVerified) {
      reconnectLock.current = true
      setReconnecting(true)
    } else {
      setSession('loading')
      setUser(null)
      setLastSynced(null)
      setBookings(initial())
      setNotifications(initial())
      setPackages(initial())
    }

    const deadline = requestDeadline()
    authApi.me(deadline.signal)
      .then(res => {
        if (!alive) return

        if (!navigator.onLine) return
        if (deadline.timedOut()) throw new Error('Session verification timed out.')
        if (!res.user.isActive) {
          sessionValid.current = false
          setUser(null)
          setBookings(initial())
          setNotifications(initial())
          setPackages(initial())
          setLastSynced(null)
          setSession('error')
          setMessage('This account is not active.')
          return
        }

        if (res.user.role !== 'USER') {
          sessionValid.current = false
          setUser(null)
          setBookings(initial())
          setNotifications(initial())
          setPackages(initial())
          setLastSynced(null)
          router.replace('/profile')
          return
        }

        sessionValid.current = true
        setUser(res.user)
        offlineRef.current = false
        setIsOffline(false)
        setBookings(initial())
        setNotifications(initial())
        setPackages(initial())
        setLastSynced(null)
        setSession('ready')

      })
      .catch(e => {
        if (!alive) return

        if (
          e instanceof AuthApiError &&
          e.status === 401
        ) {
          sessionValid.current = false
          setUser(null)
          setBookings(initial())
          setNotifications(initial())
          setPackages(initial())
          setLastSynced(null)
          if (previouslyVerified) setSession('expired')
          else router.replace('/login')
          return
        }

        if (!navigator.onLine) {
          offlineRef.current = true
          setIsOffline(true)
        } else {
          sessionValid.current = false
          setIsOffline(false)
          offlineRef.current = false
          setUser(null)
          setBookings(initial())
          setNotifications(initial())
          setPackages(initial())
          setLastSynced(null)
          setSession('error')
        }

        setMessage(
          deadline.timedOut() ? 'Session verification timed out. Please retry.' : e instanceof Error
            ? e.message
            : 'Unable to verify your session.'
        )
      })
      .finally(() => {
        deadline.finish()
        if (alive) {
          reconnectLock.current = false
          setReconnecting(false)
        }
      })

    return () => {
      alive = false
      deadline.cancel()
      reconnectLock.current = false
    }

  }, [preview, retry, router])

  const expireSession = useCallback(() => {
    sessionValid.current = false
    setSession('expired')
    setLastSynced(null)
    setUser(null)
    setBookings(initial<BookingRecord>())
    setNotifications(initial<NotificationRecord>())
    setPackages(initial<TravelPackage>())
    setProfileModalOpen(false)
    setShowOnboarding(false)
    setMenu(false)
    setMessage('')
    setMarking(false)
  }, [])

  const userId = user?.id
  useEffect(() => {
    if (preview || session !== 'ready' || !userId) {
      setShowOnboarding(false)
      return
    }
    try {
      setShowOnboarding(localStorage.getItem(`ghoomi:onboarding:dismissed:${userId}`) !== 'true')
    } catch {
      setShowOnboarding(false)
    }
  }, [preview, session, userId])

  const dismissOnboarding = () => {
    if (!user) return
    try {
      localStorage.setItem(`ghoomi:onboarding:dismissed:${user.id}`, 'true')
    } catch {
      // Dismiss for this visit when storage is unavailable.
    }
    setShowOnboarding(false)
  }

  const handleProfileSave = async (details: ProfileCompletionInput) => {
    if (offlineRef.current || reconnectLock.current || !navigator.onLine) throw new Error('Reconnect before updating your profile.')
    if (!user || !sessionValid.current) throw new Error('Please sign in again.')
    try {
      const { user: current } = await authApi.me()
      if (current.id !== user.id || current.role !== 'USER' || !current.isActive) {
        expireSession()
        return
      }
      if (offlineRef.current || reconnectLock.current || !navigator.onLine) throw new Error('Reconnect before updating your profile.')
      const updated = await ghoomiApi.completeProfile(details)
      if (!sessionValid.current) return
      if (updated.id !== user.id || updated.role !== 'USER' || !updated.isActive || !isProfileComplete(updated)) {
        throw new Error('Profile completion could not be verified.')
      }
      setUser(updated)
      setProfileModalOpen(false)
    } catch (error) {
      if (error instanceof AuthApiError && error.status === 401) {
        expireSession()
        return
      }
      throw error
    }
  }

  // Independent section requests and retries.
  useEffect(() => {
    if (preview || session !== 'ready' || !user || readOnly) return

    let alive = true
    const deadline = requestDeadline()
    setBookings(old => old.state === 'ready' ? { ...old, refreshing: true, refreshError: undefined } : initial<BookingRecord>())

    ghoomiApi.getBookings(deadline.signal)
      .then(r => {
        if (!alive || !sessionValid.current) return
        if (!Array.isArray(r.bookings)) throw new Error('Invalid bookings response')
        if (offlineRef.current) return
        if (deadline.timedOut()) throw new Error('Request timed out')
        setBookings({ state: 'ready', items: r.bookings })
        setLastSynced(Date.now())
      })
      .catch(error => {
        if (!alive || !sessionValid.current) return
        if (error instanceof AuthApiError && error.status === 401) {
          expireSession()
          return
        }
        if (offlineRef.current || !navigator.onLine) return
        const text = deadline.timedOut() ? 'Request timed out. Please retry.' : 'Unable to update bookings. Please retry.'
        setBookings(old => old.state === 'ready' ? { ...old, refreshing: false, refreshError: text } : { state: 'error', items: [], refreshError: text })
      }).finally(deadline.finish)

    return () => { alive = false; deadline.cancel() }
  }, [preview, session, user, bookingsRetry, expireSession, readOnly])

  useEffect(() => {
    if (preview || session !== 'ready' || !user || readOnly) return

    let alive = true
    const deadline = requestDeadline()
    setNotifications(old => old.state === 'ready' ? { ...old, refreshing: true, refreshError: undefined } : initial<NotificationRecord>())

    ghoomiApi.getNotifications(deadline.signal)
      .then(r => {
        if (!alive || !sessionValid.current) return
        if (!Array.isArray(r.notifications)) throw new Error('Invalid notifications response')
        if (offlineRef.current) return
        if (deadline.timedOut()) throw new Error('Request timed out')
        setNotifications({ state: 'ready', items: r.notifications })
        setLastSynced(Date.now())
      })
      .catch(error => {
        if (!alive || !sessionValid.current) return
        if (error instanceof AuthApiError && error.status === 401) {
          expireSession()
          return
        }
        if (offlineRef.current || !navigator.onLine) return
        const text = deadline.timedOut() ? 'Request timed out. Please retry.' : 'Unable to update notifications. Please retry.'
        setNotifications(old => old.state === 'ready' ? { ...old, refreshing: false, refreshError: text } : { state: 'error', items: [], refreshError: text })
      }).finally(deadline.finish)

    return () => { alive = false; deadline.cancel() }
  }, [preview, session, user, notificationsRetry, expireSession, readOnly])

  useEffect(() => {
    if (preview || session !== 'ready' || !user || readOnly) return

    let alive = true
    const deadline = requestDeadline()
    setPackages(old => old.state === 'ready' ? { ...old, refreshing: true, refreshError: undefined } : initial<TravelPackage>())

    ghoomiApi.getPackages(deadline.signal)
      .then(r => {
        if (!alive || !sessionValid.current) return
        if (!Array.isArray(r.packages)) throw new Error('Invalid packages response')
        if (offlineRef.current) return
        if (deadline.timedOut()) throw new Error('Request timed out')
        setPackages({ state: 'ready', items: r.packages })
        setLastSynced(Date.now())
      })
      .catch(error => {
        if (!alive || !sessionValid.current) return
        if (error instanceof AuthApiError && error.status === 401) {
          expireSession()
          return
        }
        if (offlineRef.current || !navigator.onLine) return
        const text = deadline.timedOut() ? 'Request timed out. Please retry.' : 'Unable to update packages. Please retry.'
        setPackages(old => old.state === 'ready' ? { ...old, refreshing: false, refreshError: text } : { state: 'error', items: [], refreshError: text })
      }).finally(deadline.finish)

    return () => { alive = false; deadline.cancel() }
  }, [preview, session, user, packagesRetry, expireSession, readOnly])

  // ==========================================
  // EXISTING LOGOUT
  // ==========================================

  const logout = async () => {
    if (busy || preview || offlineRef.current || reconnectLock.current || !navigator.onLine) return

    setBusy(true)
    setMessage('')

    try {
      await signOut()
      sessionValid.current = false
      setProfileModalOpen(false)
      setShowOnboarding(false)

      setLastSynced(null)
      // Clear authenticated account information.
      setUser(null)

      // Clear private dashboard data.
      setBookings(initial<BookingRecord>())
      setNotifications(initial<NotificationRecord>())
      setPackages(initial<TravelPackage>())

      // Reset dashboard state.
      setMenu(false)
      setSession('loading')

      // Redirect to public landing page.
      router.replace(LOGOUT_REDIRECT)
      router.refresh()

    } catch (e) {
      setMessage(
        e instanceof Error
          ? e.message
          : 'Logout failed. Please try again.'
      )

    } finally {
      setBusy(false)
    }
  }

  // ==========================================
  // EXISTING NOTIFICATION FUNCTIONALITY
  // ==========================================

  const markAll = async () => {
    if (marking || preview || !sessionValid.current || offlineRef.current || reconnectLock.current || !navigator.onLine) return

    setMarking(true)
    setMessage('')

    const unread = notifications.items.filter(n => !n.read)

    const results = await Promise.allSettled(
      unread.map(n =>
        ghoomiApi.markNotificationRead(n._id)
      )
    )

    if (!sessionValid.current) return
    if (results.some(r => r.status === 'rejected' && r.reason instanceof AuthApiError && r.reason.status === 401)) {
      expireSession()
      return
    }

    const ids = new Set(
      unread
        .filter((_, i) => results[i].status === 'fulfilled')
        .map(n => n._id)
    )

    setNotifications(old => ({
      ...old,
      items: old.items.map(n =>
        ids.has(n._id)
          ? { ...n, read: true }
          : n
      )
    }))

    if (results.some(r => r.status === 'rejected')) {
      setMessage(
        'Some notifications could not be marked as read.'
      )
    }

    setMarking(false)
  }

  // ==========================================
  // EXISTING TRIP SEARCH
  // ==========================================

  const plan = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()

    if (end && start && end < start) {
      setPlanMessage(
        'End date must be on or after the start date.'
      )
      return
    }

    setQuery(destination.trim())
    setCategory('all')

    setPlanMessage(
      'Showing matching travel packages. Dates and traveller count are not checked for availability; itinerary planning is not connected.'
    )

    document
      .getElementById('packages')
      ?.scrollIntoView()
  }

  const unread =
    notifications.state === 'ready'
      ? notifications.items.filter(n => !n.read).length
      : null

  const shown = packages.items.filter(
    p =>
      (category === 'all' || p.category === category) &&
      `${p.title} ${p.destination} ${p.summary}`
        .toLowerCase()
        .includes(query.trim().toLowerCase())
  )

  // ==========================================
  // AUTHENTICATION PROTECTION
  // ==========================================

  if (!preview && session === 'expired') return <SessionExpiredState />

  if (!preview && readOnly) {
    const verified = session === 'ready' && sessionValid.current && !!user
    return (
      <div className={s.root}>
        <main className={s.main}>
          <OfflineState
            lastSynced={verified ? lastSynced : null}
            retrying={reconnecting}
            hasCachedData={verified && [bookings, notifications, packages].some(d => d.state === 'ready')}
            onRetry={() => {
              if (!navigator.onLine || reconnectLock.current) return
              setMessage('')
              setRetry(v => v + 1)
            }}
          />
          {message && <p role="alert" className={s.error}>{message}</p>}
          {verified && (
            <>
              <section className={s.panel}>
                <h2>My Bookings · Offline copy</h2>
                {bookings.state !== 'ready' ? <p>No previously loaded booking information.</p> : bookings.items.length === 0 ? <p>No bookings in the last loaded response.</p> : (
                  <div className={s.cards}>
                    {bookings.items.map(b => (
                      <article key={b._id} className={s.card}>
                        <h3>{b.serviceName}</h3>
                        <p>{b.destination} · {dateText(b.travelDate)}</p>
                        <small>{b.bookingCode}</small>
                        <p>{b.status === 'PENDING_REVIEW' ? 'Pending Confirmation' : b.status === 'CONFIRMED_BY_PROVIDER' ? 'Confirmed' : b.status === 'CANCELLED' ? 'Cancelled' : 'Unknown status'}</p>
                      </article>
                    ))}
                  </div>
                )}
              </section>
              <section className={s.panel}>
                <h2>Notifications · Offline copy</h2>
                {notifications.state !== 'ready' ? <p>No previously loaded notifications.</p> : notifications.items.length === 0 ? <p>No notifications in the last loaded response.</p> : notifications.items.map(n => (
                  <div key={n._id} className={s.notification}><div><strong>{n.title}</strong><p>{n.message}</p><small>{dateText(n.createdAt)}</small></div></div>
                ))}
              </section>
              <section className={s.panel}>
                <h2>Travel packages · Offline copy</h2>
                {packages.state !== 'ready' ? <p>No previously loaded packages.</p> : packages.items.length === 0 ? <p>No packages in the last loaded response.</p> : (
                  <div className={s.cards}>{packages.items.map(p => <article key={p._id} className={s.card}><h3>{p.title}</h3><p>{p.destination}</p><small>Previously listed estimate: {money(p.estimatedPriceInr)}</small></article>)}</div>
                )}
              </section>
              <section className={s.panel}>
                <h2>Emergency Contact</h2>
                {user?.preferences?.emergencyContactName && user.preferences.emergencyContactPhone ? <p>{user.preferences.emergencyContactName} · {user.preferences.emergencyContactPhone}</p> : <p>No emergency contact in your loaded profile.</p>}
              </section>
              <p>Reconnect to manage your account or sign out securely.</p>
            </>
          )}
        </main>
      </div>
    )
  }

  if (!preview && session !== 'ready') {
    return (
      <main className={s.gate}>

        {session === 'loading' ? (
          <>
            <Loader2
              className={s.spin}
              size={28}
            />

            <h1>Checking your session…</h1>
          </>
        ) : (
          <>
            <ShieldCheck size={32} />

            <h1>Dashboard unavailable</h1>

            <p role="alert">{message}</p>

            <button
              className={s.primary}
              onClick={() => {
                setMessage('')
                setRetry(v => v + 1)
              }}
            >
              <RefreshCw size={16} />
              Retry
            </button>

            <Link href="/login">
              Back to Login
            </Link>
          </>
        )}

      </main>
    )
  }

  // ==========================================
  // MAIN DASHBOARD
  // ==========================================

  return (
    <div className={s.root}>

      {/* HEADER — Updated sidebar state */}

      <DashboardHeader
        user={user}
        unread={unread}
        query={query}
        setQuery={setQuery}
        menuOpen={menu}
        onMenu={() => setMenu(v => !v)}
        onLogout={() => void logout()}
        busy={busy}
        preview={preview}
      />

      {/* DYNAMIC SIDEBAR LAYOUT */}

      <div
        className={`${s.layout} ${menu ? s.layoutOpen : s.layoutClosed
          }`}
      >

        <DashboardSidebar
          open={menu}
          onClose={() => setMenu(false)}
          onLogout={() => void logout()}
          busy={busy}
          preview={preview}
          unread={unread}
        />

        <main
          className={s.main}
          id="overview"
        >

          {preview && (
            <div className={s.preview}>
              Development preview · No account data or backend
              requests. Authentication is required on /dashboard.
            </div>
          )}

          {message && (
            <p
              role="alert"
              className={s.error}
            >
              {message}
            </p>
          )}

          {!preview && (
            <div className={s.sectionTitle}>
              <span role="status">{[bookings, notifications, packages].some(x => x.refreshing) ? 'Refreshing dashboard…' : lastSynced ? `Last successful update: ${new Date(lastSynced).toLocaleTimeString('en-IN')}` : 'Dashboard updates'}</span>
              <button className={s.textButton} disabled={marking || busy || [bookings, notifications, packages].some(x => x.refreshing || x.state === 'loading')} onClick={() => { setBookingsRetry(v => v + 1); setNotificationsRetry(v => v + 1); setPackagesRetry(v => v + 1) }}><RefreshCw size={16} /> Refresh dashboard</button>
            </div>
          )}
          {!preview && user && showOnboarding && (
            <FirstTimeUserState
              name={user.name}
              profileComplete={isProfileComplete(user)}
              onCompleteProfile={() => setProfileModalOpen(true)}
              onDismiss={dismissOnboarding}
            />
          )}

          {!preview && user && !isProfileComplete(user) && (
            <IncompleteProfileState
              missingFields={getMissingProfileFields(user)}
              onComplete={() => setProfileModalOpen(true)}
            />
          )}

          {/* ======================================
              WELCOME BANNER
          ====================================== */}

          <section
            className={s.hero}
            id="planner"
          >

            <div className={s.heroTop}>

              <div>
                <h1>
                  {user?.name?.trim()
                    ? showOnboarding ? `Welcome, ${user.name}!` : `Welcome back, ${user.name}!`
                    : 'Welcome to Ghoomi'}
                </h1>

                <p>Where to next?</p>
              </div>

              <button
                className={s.primary}
                onClick={() =>
                  document
                    .getElementById('destination')
                    ?.focus()
                }
              >
                <Plus size={18} />
                Plan a Trip
              </button>

            </div>

            <form
              className={s.planForm}
              onSubmit={plan}
            >

              <label>
                <MapPin size={19} />

                <span>
                  Destination

                  <input
                    id="destination"
                    placeholder="Where to?"
                    value={destination}
                    onChange={e =>
                      setDestination(e.target.value)
                    }
                  />
                </span>
              </label>

              <label>
                <CalendarDays size={19} />

                <span>
                  Start date

                  <input
                    type="date"
                    value={start}
                    onChange={e => setStart(e.target.value)}
                  />
                </span>
              </label>

              <label>
                <CalendarDays size={19} />

                <span>
                  End date

                  <input
                    type="date"
                    min={start || undefined}
                    value={end}
                    onChange={e => setEnd(e.target.value)}
                  />
                </span>
              </label>

              <label>
                <Users size={19} />

                <span>
                  Travellers

                  <select
                    value={travellers}
                    onChange={e =>
                      setTravellers(e.target.value)
                    }
                  >

                    {Array.from(
                      { length: 10 },
                      (_, i) => (
                        <option
                          key={i + 1}
                          value={i + 1}
                        >
                          {i + 1}{' '}
                          {i === 0
                            ? 'Traveller'
                            : 'Travellers'}
                        </option>
                      )
                    )}

                  </select>
                </span>
              </label>

              <button
                className={s.primary}
                type="submit"
              >
                <Search size={17} />
                Search & Plan
              </button>

            </form>

            {planMessage && (
              <p
                className={s.planMessage}
                role="status"
              >
                {planMessage}
              </p>
            )}

          </section>

          {/* ======================================
              QUICK ACCESS
          ====================================== */}

          <section>

            <h2>Quick Access</h2>

            <div className={s.quick}>

              {quick.map(([label, Icon, href]) => (
                <a
                  key={label}
                  href={href}
                >
                  <Icon size={27} />
                  <span>{label}</span>
                </a>
              ))}

            </div>

          </section>

          {/* ======================================
              MY TRIPS AND NOTIFICATIONS
          ====================================== */}

          <div className={s.split}>

            <section id="trips">

              <div className={s.sectionTitle}>
                <h2>My Trips</h2>
              </div>

              <Notice>
                <Luggage size={32} />
                <strong>Your next adventure starts here</strong>
                <p>
                  Explore destinations and start planning your next
                  journey with Ghoomi. Saved itineraries are not
                  available yet.
                </p>
                <a href="#planner">
                  Explore Destinations
                  <ArrowRight size={15} />
                </a>
              </Notice>

            </section>

            <section id="notifications">
              {!preview && notifications.refreshing && <p role="status">Refreshing notifications…</p>}
              {!preview && notifications.state === 'ready' && notifications.refreshError && (
                <div role="alert" className={s.error}>{notifications.refreshError} Showing last loaded data. <button className={s.textButton} onClick={() => setNotificationsRetry(v => v + 1)}>Retry</button></div>
              )}

              <div className={s.sectionTitle}>

                <h2>Notifications</h2>

                <button
                  className={s.textButton}
                  disabled={preview || marking || !unread}
                  onClick={() => void markAll()}
                >
                  {marking
                    ? 'Updating…'
                    : 'Mark all read'}
                </button>

              </div>

              <div className={s.panel}>

                {preview ? (

                  <Notice>
                    <Bell size={30} />
                    <strong>Stay up to date</strong>
                    <p>
                      Sign in to view booking updates, travel alerts
                      and important notifications.
                    </p>
                  </Notice>

                ) : notifications.state === 'loading' ? (

                  <SectionSkeleton count={3} variant="list" />

                ) : notifications.state === 'error' ? (

                  <ErrorState
                    title="Notifications unavailable"
                    description={notifications.refreshError || "Unable to load notifications. Please retry."}
                    onRetry={() => setNotificationsRetry(v => v + 1)}
                  />

                ) : notifications.items.length === 0 ? (

                  <EmptyState
                    kind="notifications"
                    title="You're all caught up!"
                    description="New travel updates and important notifications will appear here."
                  />

                ) : (

                  notifications.items
                    .slice(0, 5)
                    .map(n => (

                      <div
                        className={s.notification}
                        key={n._id}
                      >

                        <span
                          className={`${s.dot} ${n.read ? s.read : ''
                            }`}
                        />

                        <div>

                          <strong>{n.title}</strong>

                          <p>{n.message}</p>

                          <small>
                            {dateText(n.createdAt)}
                          </small>

                        </div>

                      </div>

                    ))

                )}

                <Link
                  className={s.textButton}
                  href="/profile"
                >
                  View notifications in profile
                </Link>

              </div>

            </section>

          </div>

          {/* ======================================
              MY BOOKINGS
          ====================================== */}

          <section id="bookings">
            {!preview && bookings.refreshing && <p role="status">Refreshing bookings…</p>}
            {!preview && bookings.state === 'ready' && bookings.refreshError && (
              <div role="alert" className={s.error}>{bookings.refreshError} Showing last loaded data. <button className={s.textButton} onClick={() => setBookingsRetry(v => v + 1)}>Retry</button></div>
            )}

            <div className={s.sectionTitle}>

              <h2>My Bookings</h2>

              <Link href="/bookings">
                View all bookings
              </Link>

            </div>

            {preview ? (

              <Notice>
                <Ticket size={32} />
                <strong>Your bookings, all in one place</strong>
                <p>Sign in to view and manage your travel bookings.</p>
              </Notice>

            ) : bookings.state === 'loading' ? (

              <SectionSkeleton count={3} variant="card" />

            ) : bookings.state === 'error' ? (

              <ErrorState
                title="Bookings unavailable"
                description={bookings.refreshError || "Unable to load bookings. Please retry."}
                onRetry={() => setBookingsRetry(v => v + 1)}
              />

            ) : bookings.items.length === 0 ? (

              <EmptyState
                kind="bookings"
                title="No bookings yet"
                description="Your upcoming travel reservations and booking details will appear here."
                actionLabel="Explore Booking Options"
                actionHref="/bookings"
              />

            ) : (

              <div className={s.cards}>

                {bookings.items.slice(0, 3).map(b => (

                  <article
                    className={s.card}
                    key={b._id}
                  >

                    <span className={`${s.tag} ${b.status === 'PENDING_REVIEW' ? s.bookingPending : b.status === 'CONFIRMED_BY_PROVIDER' ? s.bookingConfirmed : b.status === 'CANCELLED' ? s.bookingCancelled : ''}`}>
                      {b.status === 'PENDING_REVIEW' ? 'Pending Confirmation' : b.status === 'CONFIRMED_BY_PROVIDER' ? 'Confirmed' : b.status === 'CANCELLED' ? 'Cancelled' : 'Unknown status'}
                    </span>

                    <h3>{b.serviceName}</h3>

                    <p>
                      {b.destination} · {dateText(b.travelDate)}
                    </p>

                    <small>
                      {b.bookingCode} · {b.travellerCount} traveller(s)
                    </small>

                    <small>Payment: {b.paymentStatus === 'VERIFIED_PAID' ? 'Verified paid' : b.paymentStatus === 'UNPAID' ? 'Unpaid' : b.paymentStatus === 'FAILED' ? 'Failed' : 'Unknown'}</small>
                    <p className={s.bookingStatusNote}>{b.status === 'PENDING_REVIEW' ? 'Awaiting provider confirmation.' : b.status === 'CANCELLED' ? 'This booking is cancelled. Refund status is not available.' : b.status === 'CONFIRMED_BY_PROVIDER' ? 'Confirmed by the provider.' : 'Booking status could not be identified.'}</p>
                    <Link href="/bookings">
                      {b.status === 'CANCELLED' ? 'View booking details' : 'Manage booking'}
                      <ArrowRight size={15} />
                    </Link>

                  </article>

                ))}

              </div>

            )}

          </section>

          {/* ======================================
              MEMBER DEALS AND PICKS
          ====================================== */}

          <section id="packages">
            {!preview && packages.refreshing && <p role="status">Refreshing packages…</p>}
            {!preview && packages.state === 'ready' && packages.refreshError && (
              <div role="alert" className={s.error}>{packages.refreshError} Showing last loaded data. <button className={s.textButton} onClick={() => setPackagesRetry(v => v + 1)}>Retry</button></div>
            )}

            <div className={s.sectionTitle}>

              <div>

                <h2>Member Deals & Picks</h2>

                <p>
                  Explore available travel packages.
                  No verified discounts are connected.
                </p>

              </div>

              <button
                className={s.textButton}
                onClick={() => {
                  setQuery('')
                  setCategory('all')
                }}
              >
                Clear filters
              </button>

            </div>

            <div className={s.filters}>

              {[
                'all',
                'holiday',
                'hotel',
                'restaurant',
                'tour',
                'transport'
              ].map(c => (

                <button
                  key={c}
                  aria-pressed={category === c}
                  className={
                    category === c ? s.selected : ''
                  }
                  onClick={() => setCategory(c)}
                >
                  {c === 'all'
                    ? 'All packages'
                    : c}
                </button>

              ))}

            </div>

            {preview ? (

              <Notice>
                <MapPin size={32} />
                <strong>Discover your next destination</strong>
                <p>
                  Available travel packages and destination
                  recommendations will appear here when
                  the service is connected.
                </p>
              </Notice>

            ) : packages.state === 'loading' ? (

              <SectionSkeleton count={3} variant="card" />

            ) : packages.state === 'error' ? (

              <ErrorState
                title="Packages unavailable"
                description={packages.refreshError || "Unable to load packages. Please retry."}
                onRetry={() => setPackagesRetry(v => v + 1)}
              />

            ) : packages.items.length === 0 ? (

              <EmptyState
                kind="packages"
                title="No packages available yet"
                description="Available travel packages will appear here when they are added."
              />

            ) : shown.length === 0 ? (

              <EmptyState
                kind="packages"
                title="No matching packages"
                description="Try searching for another destination or change your selected filters."
              />

            ) : (

              <div className={s.cards}>

                {shown.map(p => (

                  <article
                    className={s.card}
                    key={p._id}
                  >

                    <span className={s.tag}>
                      {p.category}
                    </span>

                    <h3>{p.title}</h3>

                    <p>
                      {p.destination} · {p.durationDays} days
                    </p>

                    <p>{p.summary}</p>

                    <strong>
                      Estimated {money(p.estimatedPriceInr)}
                    </strong>

                    <small>
                      {p.availabilityMode.replace(/_/g, ' ')}
                    </small>

                    <Link href="/bookings">
                      View booking options
                      <ArrowRight size={15} />
                    </Link>

                  </article>

                ))}

              </div>

            )}

          </section>

          {/* ======================================
              TRAVEL SERVICES
          ====================================== */}

          <section className={s.services}>

            <article id="transport">

              <Plane size={22} />

              <h3>Transportation</h3>

              <p>
                Live flight, train, bus and cab availability
                is not connected.
              </p>

              <button
                onClick={() => {
                  setCategory('transport')

                  document
                    .getElementById('packages')
                    ?.scrollIntoView()
                }}
              >
                Browse transport packages
              </button>

            </article>

            <article id="stays">

              <Hotel size={22} />

              <h3>Accommodation</h3>

              <p>
                Explore listed hotel packages;
                live room availability is not connected.
              </p>

              <button
                onClick={() => {
                  setCategory('hotel')

                  document
                    .getElementById('packages')
                    ?.scrollIntoView()
                }}
              >
                Browse hotel packages
              </button>

            </article>

            <article id="food">

              <Utensils size={22} />

              <h3>Food & Activities</h3>

              <p>
                Explore listed restaurant and tour packages.
              </p>

              <button
                onClick={() => {
                  setCategory('restaurant')

                  document
                    .getElementById('packages')
                    ?.scrollIntoView()
                }}
              >
                Browse food packages
              </button>

            </article>

          </section>

          {/* ======================================
              CUSTOMER SUPPORT AND SAFETY
          ====================================== */}

          <div className={s.bottom}>

            <section
              id="support"
              className={s.panel}
            >

              <Headset size={25} />

              <h2>Customer Support</h2>

              <p>
                Need help with a booking or travel enquiry?
              </p>

              <Link
                className={s.primary}
                href="/contact"
              >
                Contact Support
              </Link>

            </section>

            <section
              id="safety"
              className={s.panel}
            >

              <ShieldCheck size={25} />

              <h2>
                Profile & Emergency Contact
              </h2>

              {preview ? (

                <p>
                  Sign in to view your emergency contact.
                </p>

              ) : user?.preferences?.emergencyContactName &&
                user.preferences.emergencyContactPhone ? (

                <p>
                  {user.preferences.emergencyContactName}
                  {' · '}
                  {user.preferences.emergencyContactPhone}
                </p>

              ) : (

                <p>
                  Add an emergency contact to your profile.
                </p>

              )}

              <Link
                className={s.secondary}
                href="/profile"
              >
                Manage Profile
              </Link>

            </section>

          </div>

          {/* ======================================
              FOOTER
          ====================================== */}

          <footer className={s.footer}>

            <span>
              Ghoomi · You Enjoy the Journey.
              Ghoomi Manages the Journey.
            </span>

            <Link href="/contact">
              Contact
            </Link>

            <Link href="/reviews">
              Reviews
            </Link>

            <Link href="/">
              Home
            </Link>

          </footer>

        </main>

      </div>

      {!preview && user && profileModalOpen && (
        <CompleteProfileModal
          key={user.id}
          user={user}
          onClose={() => setProfileModalOpen(false)}
          onSave={handleProfileSave}
        />
      )}

    </div>
  )

}
