'use client'

import { useEffect, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Loader2, RefreshCw, ShieldCheck } from 'lucide-react'

import { authApi, AuthApiError, type AuthUser } from '@/services/auth-api'
import {
  ghoomiApi,
  type BookingRecord,
  type NotificationRecord,
  type TravelPackage,
  type TripRecord,
} from '@/services/ghoomi-api'

import DashboardHeader from './DashboardHeader'
import DashboardSidebar from './DashboardSidebar'
import {
  DashboardBookingsSection,
  DashboardPackagesSection,
  DashboardPlannerSection,
  DashboardQuickAccess,
  DashboardServicesAndSupport,
  DashboardTripsAndNotifications,
} from './DashboardSections'
import { initialDashboardData } from './dashboard-utils'
import s from './dashboard.module.css'

export default function Dashboard({ preview = false }: { preview?: boolean }) {
  const router = useRouter()

  const [user, setUser] = useState<AuthUser | null>(null)
  const [session, setSession] = useState<'loading' | 'ready' | 'error'>('loading')
  const [retry, setRetry] = useState(0)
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
    setSession('loading')
    setUser(null)
    setBookings(initialDashboardData())
    setTrips(initialDashboardData())
    setNotifications(initialDashboardData())
    setPackages(initialDashboardData())

    authApi.me()
      .then((res) => {
        if (!alive) return

        if (!res.user.isActive) {
          setSession('error')
          setMessage('This account is not active.')
          return
        }

        if (res.user.role !== 'USER') {
          router.replace('/profile')
          return
        }

        setUser(res.user)
        setSession('ready')

        ghoomiApi.getBookings()
          .then((r) => {
            if (alive) setBookings({ state: 'ready', items: r.bookings })
          })
          .catch(() => {
            if (alive) setBookings({ state: 'error', items: [] })
          })

        ghoomiApi.getTrips()
          .then((r) => {
            if (alive) setTrips({ state: 'ready', items: r.trips || [] })
          })
          .catch(() => {
            if (alive) setTrips({ state: 'error', items: [] })
          })

        ghoomiApi.getNotifications()
          .then((r) => {
            if (alive) setNotifications({ state: 'ready', items: r.notifications })
          })
          .catch(() => {
            if (alive) setNotifications({ state: 'error', items: [] })
          })

        ghoomiApi.getPackages()
          .then((r) => {
            if (alive) setPackages({ state: 'ready', items: r.packages })
          })
          .catch(() => {
            if (alive) setPackages({ state: 'error', items: [] })
          })
      })
      .catch((e) => {
        if (!alive) return

        if (e instanceof AuthApiError && e.status === 401) {
          router.replace('/login')
          return
        }

        setSession('error')
        setMessage(e instanceof Error ? e.message : 'Unable to verify your session.')
      })

    return () => {
      alive = false
    }
  }, [preview, retry, router])

  const logout = async () => {
    if (busy || preview) return

    setBusy(true)
    setMessage('')

    try {
      await authApi.logout()
      setUser(null)
      setSession('loading')
      router.replace('/')
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Logout failed. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const markAll = async () => {
    if (marking || preview) return

    setMarking(true)
    setMessage('')

    const unreadItems = notifications.items.filter((n) => !n.read)
    const results = await Promise.allSettled(
      unreadItems.map((n) => ghoomiApi.markNotificationRead(n._id))
    )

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
          />

          <DashboardBookingsSection preview={preview} bookings={bookings} />

          <DashboardPackagesSection
            preview={preview}
            packages={packages}
            shown={shown}
            category={category}
            setCategory={setCategory}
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
    </div>
  )
}
