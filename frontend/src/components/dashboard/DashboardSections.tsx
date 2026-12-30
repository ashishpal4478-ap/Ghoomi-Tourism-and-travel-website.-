'use client'

import Link from 'next/link'
import type { FormEvent, ReactNode } from 'react'
import {
  ArrowRight,
  Bell,
  BusFront,
  CalendarDays,
  CarFront,
  Headset,
  Hotel,
  Luggage,
  MapPin,
  Plane,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Ticket,
  TrainFront,
  Users,
  Utensils,
} from 'lucide-react'

import { PACKAGE_FILTER_CATEGORIES } from '@/constants/travel'
import type { AuthUser, BookingRecord, NotificationRecord, TravelPackage, TripRecord } from '@/types'

import { EmptyState, ErrorState, SectionSkeleton } from './DashboardStates'
import { formatDashboardDate, formatInrCurrency, type DashboardData } from './dashboard-utils'
import s from './dashboard.module.css'

const QUICK_ACCESS_ITEMS = [
  ['Plan with AI', Sparkles, '#planner'],
  ['Flights', Plane, '#transport'],
  ['Trains', TrainFront, '#transport'],
  ['Buses', BusFront, '#transport'],
  ['Cabs', CarFront, '#transport'],
  ['Hotels', Hotel, '#stays'],
  ['Food & Activities', Utensils, '#food'],
] as const

export function DashboardNotice({ children }: { children: ReactNode }) {
  return <div className={s.notice}>{children}</div>
}

export function DashboardPlannerSection({
  user,
  destination,
  setDestination,
  start,
  setStart,
  end,
  setEnd,
  travellers,
  setTravellers,
  planMessage,
  onPlan,
}: {
  user: AuthUser | null
  destination: string
  setDestination: (value: string) => void
  start: string
  setStart: (value: string) => void
  end: string
  setEnd: (value: string) => void
  travellers: string
  setTravellers: (value: string) => void
  planMessage: string
  onPlan: (e: FormEvent<HTMLFormElement>) => void
}) {
  return (
    <section className={s.hero} id="planner">
        <div className={s.heroTop}>
        <div>
          <h1>{user ? `Welcome back, ${user.name}!` : 'Welcome to Ghoomi'}</h1>
          <p>Where to next?</p>
        </div>
        <Link
          className={s.primary}
          href={
            destination.trim() || start || end
              ? `/trips?destinationLabel=${encodeURIComponent(destination.trim())}&start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}&travellers=${encodeURIComponent(travellers)}`
              : '/trips'
          }
        >
          <Plus size={18} />
          Plan a Trip
        </Link>
      </div>

      <form className={s.planForm} onSubmit={onPlan}>
        <label>
          <MapPin size={19} />
          <span>
            Destination
            <input
              id="destination"
              placeholder="Where to?"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
            />
          </span>
        </label>

        <label>
          <CalendarDays size={19} />
          <span>
            Start date
            <input type="date" value={start} onChange={(e) => setStart(e.target.value)} />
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
              onChange={(e) => setEnd(e.target.value)}
            />
          </span>
        </label>

        <label>
          <Users size={19} />
          <span>
            Travellers
            <select value={travellers} onChange={(e) => setTravellers(e.target.value)}>
              {Array.from({ length: 10 }, (_, i) => (
                <option key={i + 1} value={i + 1}>
                  {i + 1} {i === 0 ? 'Traveller' : 'Travellers'}
                </option>
              ))}
            </select>
          </span>
        </label>

        <button className={s.primary} type="submit">
          <Search size={17} />
          Search & Plan
        </button>
      </form>

      {planMessage && (
        <p className={s.planMessage} role="status">
          {planMessage}
        </p>
      )}
    </section>
  )
}

export function DashboardQuickAccess() {
  return (
    <section>
      <h2>Quick Access</h2>
      <div className={s.quick}>
        {QUICK_ACCESS_ITEMS.map(([label, Icon, href]) => (
          <a key={label} href={href}>
            <Icon size={27} />
            <span>{label}</span>
          </a>
        ))}
      </div>
    </section>
  )
}

export function DashboardTripsAndNotifications({
  preview,
  trips,
  notifications,
  marking,
  unread,
  onMarkAll,
  onRetryTrips,
  onRetryNotifications,
}: {
  preview: boolean
  trips: DashboardData<TripRecord>
  notifications: DashboardData<NotificationRecord>
  marking: boolean
  unread: number | null
  onMarkAll: () => void
  onRetryTrips?: () => void
  onRetryNotifications?: () => void
}) {
  return (
    <div className={s.split}>
      <section id="trips">
        {!preview && trips.refreshing && <p role="status">Refreshing trips…</p>}
        {!preview && trips.state === 'ready' && trips.refreshError && (
          <div role="alert" className={s.error}>
            {trips.refreshError} Showing last loaded data.{' '}
            {onRetryTrips && (
              <button className={s.textButton} onClick={onRetryTrips}>
                Retry
              </button>
            )}
          </div>
        )}
        <div className={s.sectionTitle}>
          <h2>My Trips</h2>
          <Link href="/trips">Open Trip Planner</Link>
        </div>

        {preview ? (
          <DashboardNotice>
            <Luggage size={32} />
            <strong>Your next adventure starts here</strong>
            <p>Explore verified destinations and build day-by-day itineraries with budget tracking.</p>
            <Link href="/destinations">
              Explore Destinations
              <ArrowRight size={15} />
            </Link>
          </DashboardNotice>
        ) : trips.state === 'loading' ? (
          <SectionSkeleton count={2} variant="list" />
        ) : trips.state === 'error' ? (
          <ErrorState
            title="Trips unavailable"
            description={trips.refreshError || 'Unable to load trips. Please retry.'}
            onRetry={onRetryTrips || (() => {})}
          />
        ) : trips.items.length === 0 ? (
          <EmptyState
            kind="trips"
            title="No saved trips yet"
            description="Explore Indian destinations or scaffold your first day-by-day trip itinerary."
            actionLabel="Create Trip"
            actionHref="/trips"
          />
        ) : (
          <div className={s.panel}>
            {trips.items.slice(0, 3).map((tr) => (
              <div className={s.notification} key={tr.id}>
                <span className={s.dot} />
                <div>
                  <strong>{tr.title}</strong>
                  <p>
                    {tr.originLabel} → {tr.destinationLabel} ({tr.status})
                  </p>
                  <small>
                    {tr.startDate} to {tr.endDate} ·{' '}
                    <Link href={`/trips/${encodeURIComponent(tr.id)}`}>Open Workspace →</Link>
                  </small>
                </div>
              </div>
            ))}
            <Link className={s.textButton} href="/trips">
              Manage all trips ({trips.items.length})
            </Link>
          </div>
        )}
      </section>

      <section id="notifications">
        {!preview && notifications.refreshing && <p role="status">Refreshing notifications…</p>}
        {!preview && notifications.state === 'ready' && notifications.refreshError && (
          <div role="alert" className={s.error}>
            {notifications.refreshError} Showing last loaded data.{' '}
            {onRetryNotifications && (
              <button className={s.textButton} onClick={onRetryNotifications}>
                Retry
              </button>
            )}
          </div>
        )}
        <div className={s.sectionTitle}>
          <h2>Notifications</h2>
          <button
            className={s.textButton}
            disabled={preview || marking || !unread}
            onClick={onMarkAll}
          >
            {marking ? 'Updating…' : 'Mark all read'}
          </button>
        </div>

        <div className={s.panel}>
          {preview ? (
            <DashboardNotice>
              <Bell size={30} />
              <strong>Stay up to date</strong>
              <p>Sign in to view booking updates, travel alerts and important notifications.</p>
            </DashboardNotice>
          ) : notifications.state === 'loading' ? (
            <SectionSkeleton count={3} variant="list" />
          ) : notifications.state === 'error' ? (
            <ErrorState
              title="Notifications unavailable"
              description={notifications.refreshError || 'Unable to load notifications. Please retry.'}
              onRetry={onRetryNotifications || (() => {})}
            />
          ) : notifications.items.length === 0 ? (
            <EmptyState
              kind="notifications"
              title="You're all caught up!"
              description="New travel updates and important notifications will appear here."
            />
          ) : (
            notifications.items.slice(0, 5).map((n) => (
              <div className={s.notification} key={n._id}>
                <span className={`${s.dot} ${n.read ? s.read : ''}`} />
                <div>
                  <strong>{n.title}</strong>
                  <p>{n.message}</p>
                  <small>{formatDashboardDate(n.createdAt)}</small>
                </div>
              </div>
            ))
          )}

          <Link className={s.textButton} href="/profile">
            View notifications in profile
          </Link>
        </div>
      </section>
    </div>
  )
}

export function DashboardBookingsSection({
  preview,
  bookings,
  onRetry,
}: {
  preview: boolean
  bookings: DashboardData<BookingRecord>
  onRetry?: () => void
}) {
  return (
    <section id="bookings">
      {!preview && bookings.refreshing && <p role="status">Refreshing bookings…</p>}
      {!preview && bookings.state === 'ready' && bookings.refreshError && (
        <div role="alert" className={s.error}>
          {bookings.refreshError} Showing last loaded data.{' '}
          {onRetry && (
            <button className={s.textButton} onClick={onRetry}>
              Retry
            </button>
          )}
        </div>
      )}
      <div className={s.sectionTitle}>
        <h2>My Bookings</h2>
        <Link href="/bookings">View all bookings</Link>
      </div>

      {preview ? (
        <DashboardNotice>
          <Ticket size={32} />
          <strong>Your bookings, all in one place</strong>
          <p>Sign in to view and manage your travel bookings.</p>
        </DashboardNotice>
      ) : bookings.state === 'loading' ? (
        <SectionSkeleton count={3} variant="card" />
      ) : bookings.state === 'error' ? (
        <ErrorState
          title="Bookings unavailable"
          description={bookings.refreshError || 'Unable to load bookings. Please retry.'}
          onRetry={onRetry || (() => {})}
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
          {bookings.items.slice(0, 3).map((b) => (
            <article className={s.card} key={b._id}>
              <span
                className={`${s.tag} ${
                  b.status === 'PENDING_REVIEW'
                    ? s.bookingPending
                    : b.status === 'CONFIRMED_BY_PROVIDER'
                      ? s.bookingConfirmed
                      : b.status === 'CANCELLED'
                        ? s.bookingCancelled
                        : ''
                }`}
              >
                {b.status === 'PENDING_REVIEW'
                  ? 'Pending Confirmation'
                  : b.status === 'CONFIRMED_BY_PROVIDER'
                    ? 'Confirmed'
                    : b.status === 'CANCELLED'
                      ? 'Cancelled'
                      : 'Unknown status'}
              </span>
              <h3>{b.serviceName}</h3>
              <p>
                {b.destination} · {formatDashboardDate(b.travelDate)}
              </p>
              <small>
                {b.bookingCode} · {b.travellerCount} traveller(s)
              </small>
              <small>
                Payment:{' '}
                {b.paymentStatus === 'VERIFIED_PAID'
                  ? 'Verified paid'
                  : b.paymentStatus === 'UNPAID'
                    ? 'Unpaid'
                    : b.paymentStatus === 'FAILED'
                      ? 'Failed'
                      : 'Unknown'}
              </small>
              <p className={s.bookingStatusNote}>
                {b.status === 'PENDING_REVIEW'
                  ? 'Awaiting provider confirmation.'
                  : b.status === 'CANCELLED'
                    ? 'This booking is cancelled. Refund status is not available.'
                    : b.status === 'CONFIRMED_BY_PROVIDER'
                      ? 'Confirmed by the provider.'
                      : 'Booking status could not be identified.'}
              </p>
              <Link href="/bookings">
                {b.status === 'CANCELLED' ? 'View booking details' : 'Manage booking'}
                <ArrowRight size={15} />
              </Link>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}

export function DashboardPackagesSection({
  preview,
  packages,
  shown,
  category,
  setCategory,
  onClearFilters,
  onRetry,
}: {
  preview: boolean
  packages: DashboardData<TravelPackage>
  shown: TravelPackage[]
  category: string
  setCategory: (category: string) => void
  onClearFilters: () => void
  onRetry?: () => void
}) {
  return (
    <section id="packages">
      {!preview && packages.refreshing && <p role="status">Refreshing packages…</p>}
      {!preview && packages.state === 'ready' && packages.refreshError && (
        <div role="alert" className={s.error}>
          {packages.refreshError} Showing last loaded data.{' '}
          {onRetry && (
            <button className={s.textButton} onClick={onRetry}>
              Retry
            </button>
          )}
        </div>
      )}
      <div className={s.sectionTitle}>
        <div>
          <h2>Member Deals & Picks</h2>
          <p>Explore available travel packages. No verified discounts are connected.</p>
        </div>
        <button className={s.textButton} onClick={onClearFilters}>
          Clear filters
        </button>
      </div>

      <div className={s.filters}>
        {PACKAGE_FILTER_CATEGORIES.map((c) => (
          <button
            key={c}
            aria-pressed={category === c}
            className={category === c ? s.selected : ''}
            onClick={() => setCategory(c)}
          >
            {c === 'all' ? 'All packages' : c}
          </button>
        ))}
      </div>

      {preview ? (
        <DashboardNotice>
          <MapPin size={32} />
          <strong>Discover your next destination</strong>
          <p>
            Available travel packages and destination recommendations will appear here when the
            service is connected.
          </p>
        </DashboardNotice>
      ) : packages.state === 'loading' ? (
        <SectionSkeleton count={3} variant="card" />
      ) : packages.state === 'error' ? (
        <ErrorState
          title="Packages unavailable"
          description={packages.refreshError || 'Unable to load packages. Please retry.'}
          onRetry={onRetry || (() => {})}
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
          {shown.map((p) => (
            <article className={s.card} key={p._id}>
              <span className={s.tag}>{p.category}</span>
              <h3>{p.title}</h3>
              <p>
                {p.destination} · {p.durationDays} days
              </p>
              <p>{p.summary}</p>
              <strong>Estimated {formatInrCurrency(p.estimatedPriceInr)}</strong>
              <small>{p.availabilityMode.replace(/_/g, ' ')}</small>
              <Link href="/bookings">
                View booking options
                <ArrowRight size={15} />
              </Link>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}

export function DashboardServicesAndSupport({
  preview,
  user,
  onSelectCategory,
}: {
  preview: boolean
  user: AuthUser | null
  onSelectCategory: (category: string) => void
}) {
  const jumpToCategory = (category: string) => {
    onSelectCategory(category)
    document.getElementById('packages')?.scrollIntoView()
  }

  return (
    <>
      <section className={s.services}>
        <article id="transport">
          <Plane size={22} />
          <h3>Transportation</h3>
          <p>Live flight, train, bus and cab availability is not connected.</p>
          <button onClick={() => jumpToCategory('transport')}>Browse transport packages</button>
        </article>

        <article id="stays">
          <Hotel size={22} />
          <h3>Accommodation</h3>
          <p>Explore listed hotel packages; live room availability is not connected.</p>
          <button onClick={() => jumpToCategory('hotel')}>Browse hotel packages</button>
        </article>

        <article id="food">
          <Utensils size={22} />
          <h3>Food & Activities</h3>
          <p>Explore listed restaurant and tour packages.</p>
          <button onClick={() => jumpToCategory('restaurant')}>Browse food packages</button>
        </article>
      </section>

      <div className={s.bottom}>
        <section id="support" className={s.panel}>
          <Headset size={25} />
          <h2>Customer Support</h2>
          <p>Need help with a booking or travel enquiry?</p>
          <Link className={s.primary} href="/contact">
            Contact Support
          </Link>
        </section>

        <section id="safety" className={s.panel}>
          <ShieldCheck size={25} />
          <h2>Profile & Emergency Contact</h2>
          {preview ? (
            <p>Sign in to view your emergency contact.</p>
          ) : user?.preferences?.emergencyContactName && user.preferences.emergencyContactPhone ? (
            <p>
              {user.preferences.emergencyContactName}
              {' · '}
              {user.preferences.emergencyContactPhone}
            </p>
          ) : (
            <p>Add an emergency contact to your profile.</p>
          )}
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <Link className={s.secondary} href="/profile">
              Manage Profile
            </Link>
            <Link className={s.secondary} href="/safety">
              Safety Directory
            </Link>
          </div>
        </section>
      </div>

      <footer className={s.footer}>
        <span>Ghoomi · You Enjoy the Journey. Ghoomi Manages the Journey.</span>
        <Link href="/contact">Contact</Link>
        <Link href="/reviews">Reviews</Link>
        <Link href="/">Home</Link>
      </footer>
    </>
  )
}
