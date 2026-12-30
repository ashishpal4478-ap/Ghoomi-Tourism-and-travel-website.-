'use client'

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Loader2, RefreshCw, ShieldCheck } from 'lucide-react'

import { CompleteProfileModal } from '@/components/auth/complete-profile-modal'
import { getMissingProfileFields, isProfileComplete } from '@/lib/auth-navigation'
import { LOGOUT_REDIRECT } from '@/lib/auth-session'
import { authApi, AuthApiError, type AuthUser } from '@/services/auth-api'
import {
  ghoomiApi,
  type BookingRecord,
  type NotificationRecord,
  type ProfileCompletionInput,
  type TravelPackage,
  type TripRecord,
} from '@/services/ghoomi-api'

import DashboardHeader from './DashboardHeader'
import DashboardSidebar from './DashboardSidebar'
import {
  FirstTimeUserState,
  IncompleteProfileState,
  OfflineState,
  SessionExpiredState,
} from './DashboardStates'
import {
  DashboardBookingsSection,
  DashboardPackagesSection,
  DashboardPlannerSection,
  DashboardQuickAccess,
  DashboardServicesAndSupport,
  DashboardTripsAndNotifications,
} from './DashboardSections'
import { formatDashboardDate, formatInrCurrency, initialDashboardData } from './dashboard-utils'
import s from './dashboard.module.css'

const REQUEST_TIMEOUT = 15000

function requestDeadline() {
  const controller = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, REQUEST_TIMEOUT)
  return {
    signal: controller.signal,
    timedOut: () => timedOut,
    finish: () => clearTimeout(timer),
    cancel: () => {
      clearTimeout(timer)
      controller.abort()
    },
  }
}

export default function Dashboard({ preview = false }: { preview?: boolean }) {
  const router = useRouter()
  const sessionValid = useRef(false)

  const [user, setUser] = useState<AuthUser | null>(null)
  const [session, setSession] = useState<'loading' | 'ready' | 'error' | 'expired'>('loading')
  const [showOnboarding, setShowOnboarding] = useState(false)
  const [profileModalOpen, setProfileModalOpen] = useState(false)

  const [retry, setRetry] = useState(0)
  const [bookingsRetry, setBookingsRetry] = useState(0)
  const [tripsRetry, setTripsRetry] = useState(0)
  const [notificationsRetry, setNotificationsRetry] = useState(0)
  const [packagesRetry, setPackagesRetry] = useState(0)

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

  const [bookings, setBookings] = useState(initialDashboardData<BookingRecord>)
  const [trips, setTrips] = useState(initialDashboardData<TripRecord>)
  const [notifications, setNotifications] = useState(initialDashboardData<NotificationRecord>)
  const [packages, setPackages] = useState(initialDashboardData<TravelPackage>)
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
      if (offlineRef.current) setRetry((v) => v + 1)
    }
    if (!navigator.onLine) offline()
    window.addEventListener('offline', offline)
    window.addEventListener('online', online)
    return () => {
      window.removeEventListener('offline', offline)
      window.removeEventListener('online', online)
    }
  }, [preview])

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
      setBookings(initialDashboardData())
      setTrips(initialDashboardData())
      setNotifications(initialDashboardData())
      setPackages(initialDashboardData())
    }

    const deadline = requestDeadline()
    authApi
      .me(deadline.signal)
      .then((res) => {
        if (!alive) return
        if (!navigator.onLine) return
        if (deadline.timedOut()) throw new Error('Session verification timed out.')

        if (!res.user.isActive) {
          sessionValid.current = false
          setUser(null)
          setBookings(initialDashboardData())
          setTrips(initialDashboardData())
          setNotifications(initialDashboardData())
          setPackages(initialDashboardData())
          setLastSynced(null)
          setSession('error')
          setMessage('This account is not active.')
          return
        }

        if (res.user.role !== 'USER') {
          sessionValid.current = false
          setUser(null)
          setBookings(initialDashboardData())
          setTrips(initialDashboardData())
          setNotifications(initialDashboardData())
          setPackages(initialDashboardData())
          setLastSynced(null)
          router.replace('/profile')
          return
        }

        sessionValid.current = true
        setUser(res.user)
        offlineRef.current = false
        setIsOffline(false)
        setBookings(initialDashboardData())
        setTrips(initialDashboardData())
        setNotifications(initialDashboardData())
        setPackages(initialDashboardData())
        setLastSynced(null)
        setSession('ready')
      })
      .catch((e) => {
        if (!alive) return

        if (e instanceof AuthApiError && e.status === 401) {
          sessionValid.current = false
          setUser(null)
          setBookings(initialDashboardData())
          setTrips(initialDashboardData())
          setNotifications(initialDashboardData())
          setPackages(initialDashboardData())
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
          setBookings(initialDashboardData())
          setTrips(initialDashboardData())
          setNotifications(initialDashboardData())
          setPackages(initialDashboardData())
          setLastSynced(null)
          setSession('error')
        }

        setMessage(
          deadline.timedOut()
            ? 'Session verification timed out. Please retry.'
            : e instanceof Error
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
    setBookings(initialDashboardData<BookingRecord>())
    setTrips(initialDashboardData<TripRecord>())
    setNotifications(initialDashboardData<NotificationRecord>())
    setPackages(initialDashboardData<TravelPackage>())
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
    if (offlineRef.current || reconnectLock.current || !navigator.onLine) {
      throw new Error('Reconnect before updating your profile.')
    }
    if (!user || !sessionValid.current) throw new Error('Please sign in again.')
    try {
      const { user: current } = await authApi.me({ bypassCache: true })
      if (current.id !== user.id || current.role !== 'USER' || !current.isActive) {
        expireSession()
        return
      }
      if (offlineRef.current || reconnectLock.current || !navigator.onLine) {
        throw new Error('Reconnect before updating your profile.')
      }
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
    setBookings((old) =>
      old.state === 'ready' ? { ...old, refreshing: true, refreshError: undefined } : initialDashboardData<BookingRecord>()
    )

    ghoomiApi
      .getBookings(deadline.signal)
      .then((r) => {
        if (!alive || !sessionValid.current) return
        if (!Array.isArray(r.bookings)) throw new Error('Invalid bookings response')
        if (offlineRef.current) return
        if (deadline.timedOut()) throw new Error('Request timed out')
        setBookings({ state: 'ready', items: r.bookings })
        setLastSynced(Date.now())
      })
      .catch((error) => {
        if (!alive || !sessionValid.current) return
        if (error instanceof AuthApiError && error.status === 401) {
          expireSession()
          return
        }
        if (offlineRef.current || !navigator.onLine) return
        const text = deadline.timedOut() ? 'Request timed out. Please retry.' : 'Unable to update bookings. Please retry.'
        setBookings((old) =>
          old.state === 'ready' ? { ...old, refreshing: false, refreshError: text } : { state: 'error', items: [], refreshError: text }
        )
      })
      .finally(deadline.finish)

    return () => {
      alive = false
      deadline.cancel()
    }
  }, [preview, session, user, bookingsRetry, expireSession, readOnly])

  useEffect(() => {
    if (preview || session !== 'ready' || !user || readOnly) return

    let alive = true
    const deadline = requestDeadline()
    setTrips((old) =>
      old.state === 'ready' ? { ...old, refreshing: true, refreshError: undefined } : initialDashboardData<TripRecord>()
    )

    ghoomiApi
      .getTrips('', deadline.signal)
      .then((r) => {
        if (!alive || !sessionValid.current) return
        if (!Array.isArray(r.trips)) throw new Error('Invalid trips response')
        if (offlineRef.current) return
        if (deadline.timedOut()) throw new Error('Request timed out')
        setTrips({ state: 'ready', items: r.trips })
        setLastSynced(Date.now())
      })
      .catch((error) => {
        if (!alive || !sessionValid.current) return
        if (error instanceof AuthApiError && error.status === 401) {
          expireSession()
          return
        }
        if (offlineRef.current || !navigator.onLine) return
        const text = deadline.timedOut() ? 'Request timed out. Please retry.' : 'Unable to update trips. Please retry.'
        setTrips((old) =>
          old.state === 'ready' ? { ...old, refreshing: false, refreshError: text } : { state: 'error', items: [], refreshError: text }
        )
      })
      .finally(deadline.finish)

    return () => {
      alive = false
      deadline.cancel()
    }
  }, [preview, session, user, tripsRetry, expireSession, readOnly])

  useEffect(() => {
    if (preview || session !== 'ready' || !user || readOnly) return

    let alive = true
    const deadline = requestDeadline()
    setNotifications((old) =>
      old.state === 'ready'
        ? { ...old, refreshing: true, refreshError: undefined }
        : initialDashboardData<NotificationRecord>()
    )

    ghoomiApi
      .getNotifications(deadline.signal)
      .then((r) => {
        if (!alive || !sessionValid.current) return
        if (!Array.isArray(r.notifications)) throw new Error('Invalid notifications response')
        if (offlineRef.current) return
        if (deadline.timedOut()) throw new Error('Request timed out')
        setNotifications({ state: 'ready', items: r.notifications })
        setLastSynced(Date.now())
      })
      .catch((error) => {
        if (!alive || !sessionValid.current) return
        if (error instanceof AuthApiError && error.status === 401) {
          expireSession()
          return
        }
        if (offlineRef.current || !navigator.onLine) return
        const text = deadline.timedOut()
          ? 'Request timed out. Please retry.'
          : 'Unable to update notifications. Please retry.'
        setNotifications((old) =>
          old.state === 'ready' ? { ...old, refreshing: false, refreshError: text } : { state: 'error', items: [], refreshError: text }
        )
      })
      .finally(deadline.finish)

    return () => {
      alive = false
      deadline.cancel()
    }
  }, [preview, session, user, notificationsRetry, expireSession, readOnly])

  useEffect(() => {
    if (preview || session !== 'ready' || !user || readOnly) return

    let alive = true
    const deadline = requestDeadline()
    setPackages((old) =>
      old.state === 'ready' ? { ...old, refreshing: true, refreshError: undefined } : initialDashboardData<TravelPackage>()
    )

    ghoomiApi
      .getPackages(deadline.signal)
      .then((r) => {
        if (!alive || !sessionValid.current) return
        if (!Array.isArray(r.packages)) throw new Error('Invalid packages response')
        if (offlineRef.current) return
        if (deadline.timedOut()) throw new Error('Request timed out')
        setPackages({ state: 'ready', items: r.packages })
        setLastSynced(Date.now())
      })
      .catch((error) => {
        if (!alive || !sessionValid.current) return
        if (error instanceof AuthApiError && error.status === 401) {
          expireSession()
          return
        }
        if (offlineRef.current || !navigator.onLine) return
        const text = deadline.timedOut() ? 'Request timed out. Please retry.' : 'Unable to update packages. Please retry.'
        setPackages((old) =>
          old.state === 'ready' ? { ...old, refreshing: false, refreshError: text } : { state: 'error', items: [], refreshError: text }
        )
      })
      .finally(deadline.finish)

    return () => {
      alive = false
      deadline.cancel()
    }
  }, [preview, session, user, packagesRetry, expireSession, readOnly])

  const logout = async () => {
    if (busy || preview || offlineRef.current || reconnectLock.current || !navigator.onLine) return

    setBusy(true)
    setMessage('')

    try {
      await authApi.logout()
      sessionValid.current = false
      setProfileModalOpen(false)
      setShowOnboarding(false)
      setLastSynced(null)
      setUser(null)
      setBookings(initialDashboardData())
      setTrips(initialDashboardData())
      setNotifications(initialDashboardData())
      setPackages(initialDashboardData())
      setMenu(false)
      setSession('loading')
      router.replace(LOGOUT_REDIRECT)
      router.refresh()
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Logout failed. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const markAll = async () => {
    if (marking || preview || !sessionValid.current || offlineRef.current || reconnectLock.current || !navigator.onLine) {
      return
    }

    setMarking(true)
    setMessage('')

    const unreadItems = notifications.items.filter((n) => !n.read)
    const results = await Promise.allSettled(
      unreadItems.map((n) => ghoomiApi.markNotificationRead(n._id))
    )

    if (!sessionValid.current) return
    if (results.some((r) => r.status === 'rejected' && r.reason instanceof AuthApiError && r.reason.status === 401)) {
      expireSession()
      return
    }

    const ids = new Set(
      unreadItems.filter((_, i) => results[i].status === 'fulfilled').map((n) => n._id)
    )

    setNotifications((old) => ({
      ...old,
      items: old.items.map((n) => (ids.has(n._id) ? { ...n, read: true } : n)),
    }))

    if (results.some((r) => r.status === 'rejected')) {
      setMessage('Some notifications could not be marked as read.')
    }

    setMarking(false)
  }

  const plan = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()

    if (end && start && end < start) {
      setPlanMessage('End date must be on or after the start date.')
      return
    }

    setQuery(destination.trim())
    setCategory('all')
    setPlanMessage(
      destination.trim()
        ? `Showing packages matching "${destination.trim()}" — or open the Trip Planner to build a multi-day itinerary and budget.`
        : 'Showing available travel packages. Use the Trip Planner below to create a full itinerary and budget.'
    )

    document.getElementById('packages')?.scrollIntoView()
  }

  const unread =
    notifications.state === 'ready'
      ? notifications.items.filter((n) => !n.read).length
      : null

  const shown = packages.items.filter(
    (p) =>
      (category === 'all' || p.category === category) &&
      `${p.title} ${p.destination} ${p.summary}`
        .toLowerCase()
        .includes(query.trim().toLowerCase())
  )

  if (!preview && session === 'expired') return <SessionExpiredState />

  if (!preview && readOnly) {
    const verified = session === 'ready' && sessionValid.current && Boolean(user)
    return (
      <div className={s.root}>
        <main className={s.main}>
          <OfflineState
            lastSynced={verified ? lastSynced : null}
            retrying={reconnecting}
            hasCachedData={
              verified && [bookings, trips, notifications, packages].some((d) => d.state === 'ready')
            }
            onRetry={() => {
              if (!navigator.onLine || reconnectLock.current) return
              setMessage('')
              setRetry((v) => v + 1)
            }}
          />
          {message && (
            <p role="alert" className={s.error}>
              {message}
            </p>
          )}
          {verified && (
            <>
              <section className={s.panel}>
                <h2>My Bookings · Offline copy</h2>
                {bookings.state !== 'ready' ? (
                  <p>No previously loaded booking information.</p>
                ) : bookings.items.length === 0 ? (
                  <p>No bookings in the last loaded response.</p>
                ) : (
                  <div className={s.cards}>
                    {bookings.items.map((b) => (
                      <article key={b._id} className={s.card}>
                        <h3>{b.serviceName}</h3>
                        <p>
                          {b.destination} · {formatDashboardDate(b.travelDate)}
                        </p>
                        <small>{b.bookingCode}</small>
                        <p>
                          {b.status === 'PENDING_REVIEW'
                            ? 'Pending Confirmation'
                            : b.status === 'CONFIRMED_BY_PROVIDER'
                              ? 'Confirmed'
                              : b.status === 'CANCELLED'
                                ? 'Cancelled'
                                : 'Unknown status'}
                        </p>
                      </article>
                    ))}
                  </div>
                )}
              </section>
              <section className={s.panel}>
                <h2>My Trips · Offline copy</h2>
                {trips.state !== 'ready' ? (
                  <p>No previously loaded trip information.</p>
                ) : trips.items.length === 0 ? (
                  <p>No saved trips in the last loaded response.</p>
                ) : (
                  trips.items.map((tr) => (
                    <div key={tr.id} className={s.notification}>
                      <div>
                        <strong>{tr.title}</strong>
                        <p>
                          {tr.originLabel} → {tr.destinationLabel} ({tr.status})
                        </p>
                        <small>
                          {tr.startDate} to {tr.endDate}
                        </small>
                      </div>
                    </div>
                  ))
                )}
              </section>
              <section className={s.panel}>
                <h2>Notifications · Offline copy</h2>
                {notifications.state !== 'ready' ? (
                  <p>No previously loaded notifications.</p>
                ) : notifications.items.length === 0 ? (
                  <p>No notifications in the last loaded response.</p>
                ) : (
                  notifications.items.map((n) => (
                    <div key={n._id} className={s.notification}>
                      <div>
                        <strong>{n.title}</strong>
                        <p>{n.message}</p>
                        <small>{formatDashboardDate(n.createdAt)}</small>
                      </div>
                    </div>
                  ))
                )}
              </section>
              <section className={s.panel}>
                <h2>Travel packages · Offline copy</h2>
                {packages.state !== 'ready' ? (
                  <p>No previously loaded packages.</p>
                ) : packages.items.length === 0 ? (
                  <p>No packages in the last loaded response.</p>
                ) : (
                  <div className={s.cards}>
                    {packages.items.map((p) => (
                      <article key={p._id} className={s.card}>
                        <h3>{p.title}</h3>
                        <p>{p.destination}</p>
                        <small>Previously listed estimate: {formatInrCurrency(p.estimatedPriceInr)}</small>
                      </article>
                    ))}
                  </div>
                )}
              </section>
              <section className={s.panel}>
                <h2>Emergency Contact</h2>
                {user?.preferences?.emergencyContactName && user.preferences.emergencyContactPhone ? (
                  <p>
                    {user.preferences.emergencyContactName} · {user.preferences.emergencyContactPhone}
                  </p>
                ) : (
                  <p>No emergency contact in your loaded profile.</p>
                )}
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
            <Loader2 className={s.spin} size={28} />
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
                setRetry((v) => v + 1)
              }}
            >
              <RefreshCw size={16} />
              Retry
            </button>
            <Link href="/login">Back to Login</Link>
          </>
        )}
      </main>
    )
  }

  const anySectionLoadingOrRefreshing = [bookings, trips, notifications, packages].some(
    (x) => x.refreshing || x.state === 'loading'
  )
  const anySectionRefreshing = [bookings, trips, notifications, packages].some((x) => x.refreshing)

  return (
    <div className={s.root}>
      <DashboardHeader
        user={user}
        unread={unread}
        query={query}
        setQuery={setQuery}
        menuOpen={menu}
        onMenu={() => setMenu((v) => !v)}
        onLogout={() => void logout()}
        busy={busy}
        preview={preview}
      />

      <div className={`${s.layout} ${menu ? s.layoutOpen : s.layoutClosed}`}>
        <DashboardSidebar
          open={menu}
          onClose={() => setMenu(false)}
          onLogout={() => void logout()}
          busy={busy}
          preview={preview}
          unread={unread}
        />

        <main className={s.main} id="overview">
          {preview && (
            <div className={s.preview}>
              Development preview · No account data or backend requests. Authentication is required
              on /dashboard.
            </div>
          )}

          {message && (
            <p role="alert" className={s.error}>
              {message}
            </p>
          )}

          {!preview && (
            <div className={s.sectionTitle}>
              <span role="status">
                {anySectionRefreshing
                  ? 'Refreshing dashboard…'
                  : lastSynced
                    ? `Last successful update: ${new Date(lastSynced).toLocaleTimeString('en-IN')}`
                    : 'Dashboard updates'}
              </span>
              <button
                className={s.textButton}
                disabled={marking || busy || anySectionLoadingOrRefreshing}
                onClick={() => {
                  setBookingsRetry((v) => v + 1)
                  setTripsRetry((v) => v + 1)
                  setNotificationsRetry((v) => v + 1)
                  setPackagesRetry((v) => v + 1)
                }}
              >
                <RefreshCw size={16} /> Refresh dashboard
              </button>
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

          <DashboardPlannerSection
            user={user}
            destination={destination}
            setDestination={setDestination}
            start={start}
            setStart={setStart}
            end={end}
            setEnd={setEnd}
            travellers={travellers}
            setTravellers={setTravellers}
            planMessage={planMessage}
            onPlan={plan}
          />

          <DashboardQuickAccess />

          <DashboardTripsAndNotifications
            preview={preview}
            trips={trips}
            notifications={notifications}
            marking={marking}
            unread={unread}
            onMarkAll={() => void markAll()}
            onRetryTrips={() => setTripsRetry((v) => v + 1)}
            onRetryNotifications={() => setNotificationsRetry((v) => v + 1)}
          />

          <DashboardBookingsSection
            preview={preview}
            bookings={bookings}
            onRetry={() => setBookingsRetry((v) => v + 1)}
          />

          <DashboardPackagesSection
            preview={preview}
            packages={packages}
            shown={shown}
            category={category}
            setCategory={setCategory}
            onRetry={() => setPackagesRetry((v) => v + 1)}
            onClearFilters={() => {
              setQuery('')
              setCategory('all')
            }}
          />

          <DashboardServicesAndSupport
            preview={preview}
            user={user}
            onSelectCategory={setCategory}
          />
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
