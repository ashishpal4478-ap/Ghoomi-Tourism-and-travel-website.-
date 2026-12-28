'use client'

import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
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
  type BookingRecord,
  type NotificationRecord,
  type TravelPackage
} from '@/services/ghoomi-api'

import DashboardHeader from './DashboardHeader'
import DashboardSidebar from './DashboardSidebar'
import s from './dashboard.module.css'
import { signOut, LOGOUT_REDIRECT } from '@/lib/auth-session'

type Data<T> = {
  state: 'loading' | 'ready' | 'error'
  items: T[]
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

  const [user, setUser] = useState<AuthUser | null>(null)

  const [session, setSession] = useState<
    'loading' | 'ready' | 'error'
  >('loading')

  const [retry, setRetry] = useState(0)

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

    setSession('loading')
    setUser(null)
    setBookings(initial())
    setNotifications(initial())
    setPackages(initial())

    authApi.me()
      .then(res => {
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
          .then(r => {
            if (alive) {
              setBookings({
                state: 'ready',
                items: r.bookings
              })
            }
          })
          .catch(() => {
            if (alive) {
              setBookings({
                state: 'error',
                items: []
              })
            }
          })

        ghoomiApi.getNotifications()
          .then(r => {
            if (alive) {
              setNotifications({
                state: 'ready',
                items: r.notifications
              })
            }
          })
          .catch(() => {
            if (alive) {
              setNotifications({
                state: 'error',
                items: []
              })
            }
          })

        ghoomiApi.getPackages()
          .then(r => {
            if (alive) {
              setPackages({
                state: 'ready',
                items: r.packages
              })
            }
          })
          .catch(() => {
            if (alive) {
              setPackages({
                state: 'error',
                items: []
              })
            }
          })
      })
      .catch(e => {
        if (!alive) return

        if (
          e instanceof AuthApiError &&
          e.status === 401
        ) {
          router.replace('/login')
          return
        }

        setSession('error')

        setMessage(
          e instanceof Error
            ? e.message
            : 'Unable to verify your session.'
        )
      })

    return () => {
      alive = false
    }

  }, [preview, retry, router])

  // ==========================================
  // EXISTING LOGOUT
  // ==========================================

  const logout = async () => {
    if (busy || preview) return

    setBusy(true)
    setMessage('')

    try {
      await signOut()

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
    if (marking || preview) return

    setMarking(true)
    setMessage('')

    const unread = notifications.items.filter(n => !n.read)

    const results = await Promise.allSettled(
      unread.map(n =>
        ghoomiApi.markNotificationRead(n._id)
      )
    )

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
                  {user
                    ? `Welcome back, ${user.name}!`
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

                  <Notice>
                    Loading notifications…
                  </Notice>

                ) : notifications.state === 'error' ? (

                  <Notice>
                    Notifications unavailable. Try refreshing.
                  </Notice>

                ) : notifications.items.length === 0 ? (

                  <Notice>
                    <Bell size={30} />
                    <strong>You're all caught up!</strong>
                    <p>
                      New travel updates and notifications
                      will appear here.
                    </p>
                  </Notice>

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

              <Notice>
                Loading bookings…
              </Notice>

            ) : bookings.state === 'error' ? (

              <Notice>
                Bookings unavailable. Try refreshing.
              </Notice>

            ) : bookings.items.length === 0 ? (

              <Notice>
                <Ticket size={32} />
                <strong>No bookings yet</strong>
                <p>
                  Your upcoming travel reservations
                  and booking details will appear here.
                </p>
                <Link href="/bookings">
                  Explore Booking Options
                  <ArrowRight size={15} />
                </Link>
              </Notice>

            ) : (

              <div className={s.cards}>

                {bookings.items.slice(0, 3).map(b => (

                  <article
                    className={s.card}
                    key={b._id}
                  >

                    <span className={s.tag}>
                      {b.status.replace(/_/g, ' ')}
                    </span>

                    <h3>{b.serviceName}</h3>

                    <p>
                      {b.destination} · {dateText(b.travelDate)}
                    </p>

                    <small>
                      {b.bookingCode} · {b.travellerCount} traveller(s)
                    </small>

                    <Link href="/bookings">
                      Manage booking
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

              <Notice>
                Loading packages…
              </Notice>

            ) : packages.state === 'error' ? (

              <Notice>
                Travel packages unavailable. Try refreshing.
              </Notice>

            ) : shown.length === 0 ? (

              <Notice>
                No matching packages.
              </Notice>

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

    </div>
  )
}