'use client'

import { Calendar, CheckCircle2, CircleAlert, Loader2, MapPin, Plus, Shield, Trash2 } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { CompleteProfileModal } from '@/components/auth/complete-profile-modal'
import { isProfileComplete } from '@/lib/auth-navigation'
import { GhoomiAppShell } from '@/components/ghoomi/app-shell'
import { useToast } from '@/components/ghoomi/toast-provider'
import { authApi, type AuthUser } from '@/services/auth-api'
import { ghoomiApi, type BookingRecord, type PassengerInput, type TravelPackage, type ProfileCompletionInput } from '@/services/ghoomi-api'

function createSubmissionKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `ghm-${Date.now()}-${Math.random().toString(36).slice(2)}`
}

export default function BookingsPage() {
  const { showToast } = useToast()
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const submissionLock = useRef(false)
  const cancellationLock = useRef(false)
  const cancelDialog = useRef<HTMLDialogElement>(null)
  const [cancelTarget, setCancelTarget] = useState<BookingRecord | null>(null)
  const [cancelling, setCancelling] = useState(false)
  const [cancelError, setCancelError] = useState<string | null>(null)
  const [profileUser, setProfileUser] = useState<AuthUser | null>(null)
  const [user, setUser] = useState<AuthUser | null>(null)
  const [packages, setPackages] = useState<TravelPackage[]>([])
  const [bookings, setBookings] = useState<BookingRecord[]>([])
  const [error, setError] = useState<string | null>(null)
  const [status, setStatus] = useState<string | null>(null)

  const [selectedPackageId, setSelectedPackageId] = useState('')
  const [serviceName, setServiceName] = useState('')
  const [serviceCategory, setServiceCategory] = useState<'holiday' | 'hotel' | 'transport' | 'tour' | 'restaurant'>('holiday')
  const [customerName, setCustomerName] = useState('')
  const [customerEmail, setCustomerEmail] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [travelDate, setTravelDate] = useState('')
  const [pickupLocation, setPickupLocation] = useState('')
  const [destination, setDestination] = useState('')
  const [travellerCount, setTravellerCount] = useState(1)
  const [passengers, setPassengers] = useState<PassengerInput[]>([{ name: '', category: 'ADULT' }])
  const [notes, setNotes] = useState('')
  const [idempotencyKey, setIdempotencyKey] = useState(createSubmissionKey)

  useEffect(() => {
    let active = true
    Promise.all([
      ghoomiApi.getPackages().catch(() => ({ success: true as const, packages: [] })),
      authApi.me().catch(() => null),
    ])
      .then(async ([pkgRes, meRes]) => {
        if (!active) return
        setPackages(pkgRes.packages || [])
        if (meRes?.user) {
          setUser(meRes.user)
          setCustomerName(meRes.user.name || '')
          setCustomerEmail(meRes.user.email || '')
          setCustomerPhone(meRes.user.phone || '')
          const list = await ghoomiApi.getBookings().catch(() => ({ success: true as const, bookings: [] }))
          if (active) setBookings(list.bookings || [])
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    const dialog = cancelDialog.current
    if (cancelTarget && dialog && !dialog.open) dialog.showModal()
    return () => { if (dialog?.open) dialog.close() }
  }, [cancelTarget])

  const applyPackage = (pkgId: string) => {
    if (submissionLock.current || cancellationLock.current) return
    setSelectedPackageId(pkgId)
    const found = packages.find((p) => p._id === pkgId)
    if (found) {
      setServiceName(found.title)
      setServiceCategory(found.category)
      setDestination(found.destination)
      showToast({ type: 'info', title: 'Package selected', message: `${found.title} pre-filled in booking form.` })
    }
  }

  const addPassengerRow = () => {
    if (passengers.length >= 10) return
    setPassengers((prev) => [...prev, { name: '', category: 'ADULT' }])
  }

  const removePassengerRow = (idx: number) => {
    setPassengers((prev) => prev.filter((_, i) => i !== idx))
  }

  const handleProfileSave = async (details: ProfileCompletionInput) => {
    if (!profileUser) throw new Error('No profile selected.')
    const { user: current } = await authApi.me()
    if (current.id !== profileUser.id || current.role !== 'USER' || !current.isActive) {
      throw new Error('Your session has changed. Please sign in again.')
    }
    const updated = await ghoomiApi.completeProfile(details)
    if (updated.id !== profileUser.id || !isProfileComplete(updated)) {
      throw new Error('Profile completion could not be verified.')
    }
    setUser(updated)
    setCustomerName(updated.name)
    setCustomerEmail(updated.email)
    setCustomerPhone(updated.phone)
    setProfileUser(null)
    setStatus('Profile saved. Review your booking details and submit again.')
    showToast({ type: 'success', title: 'Profile completed', message: 'Review your booking and submit when ready.' })
  }

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (submissionLock.current || cancellationLock.current || cancelTarget || profileUser || !user) return
    submissionLock.current = true
    setSubmitting(true)
    setError(null)
    setStatus(null)
    try {
      const { user: current } = await authApi.me()
      if (current.id !== user.id || current.isActive !== true || current.role !== 'USER') {
        throw new Error('Your account or session is not authorized for booking. Please sign in again.')
      }
      setUser(current)
      if (!isProfileComplete(current)) {
        setProfileUser(current)
        return
      }
      if (!serviceName.trim() || !travelDate || !destination.trim() || !customerName.trim() || !customerEmail.trim() || !customerPhone.trim()) {
        throw new Error('Invalid information. Please check your details.')
      }
      const cleanedPassengers = passengers
        .map((p) => ({ ...p, name: p.name.trim() }))
        .filter((p) => p.name.length > 0)

      const res = await ghoomiApi.createBooking({
        packageId: selectedPackageId || undefined,
        serviceName: serviceName.trim(),
        serviceCategory,
        customerName: customerName.trim(),
        customerEmail: customerEmail.trim().toLowerCase(),
        customerPhone: customerPhone.trim(),
        travelDate,
        pickupLocation: pickupLocation.trim(),
        destination: destination.trim(),
        travellerCount,
        passengers: cleanedPassengers,
        notes: notes.trim(),
        idempotencyKey,
      })

      setBookings((prev) => [res.booking, ...prev.filter(b => b._id !== res.booking._id)])
      const msg = `Booking request ${res.booking.bookingCode} submitted. Status: ${res.booking.status.replaceAll('_', ' ')}. Payment: ${res.booking.paymentStatus.replaceAll('_', ' ')}.`
      setStatus(msg)
      showToast({ type: 'success', title: 'Booking submitted', message: msg })
      setNotes('')
      setIdempotencyKey(createSubmissionKey())
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Your booking was not completed. Please try again.'
      setError(msg)
      showToast({ type: 'error', title: 'Booking failed', message: msg })
    } finally {
      submissionLock.current = false
      setSubmitting(false)
    }
  }

  const closeCancel = () => {
    if (cancellationLock.current) return
    setCancelTarget(null)
    setCancelError(null)
  }

  const handleCancel = async () => {
    if (!cancelTarget || !user || cancellationLock.current || submissionLock.current) return
    const id = cancelTarget._id
    cancellationLock.current = true
    setCancelling(true)
    setCancelError(null)
    try {
      const { user: current } = await authApi.me()
      if (current.id !== user.id || !current.isActive || current.role !== 'USER') {
        throw new Error('Your session has changed. Please sign in again.')
      }
      const res = await ghoomiApi.cancelBooking(id)
      if (res.booking._id !== id || res.booking.status !== 'CANCELLED') {
        throw new Error('Cancellation was not confirmed by the server. Please check your booking status.')
      }
      setBookings(prev => prev.map(b => b._id === id ? res.booking : b))
      setCancelTarget(null)
      showToast({ type: 'success', title: 'Booking cancelled', message: `Booking ${res.booking.bookingCode} has been cancelled.` })
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to cancel booking.'
      setCancelError(msg)
      showToast({ type: 'error', title: 'Cancel failed', message: msg })
    } finally {
      cancellationLock.current = false
      setCancelling(false)
    }
  }

  return (
    <GhoomiAppShell
      title="Trip & Service Bookings"
      subtitle="Submit a travel booking request and track saved reservations. Bookings remain pending review until confirmed by an authorized provider."
    >
      {packages.length > 0 && (
        <section className="mb-8">
          <h2 className="mb-3 font-display text-lg font-bold text-foreground">Curated Planning Packages</h2>
          <div className="grid gap-4 md:grid-cols-3">
            {packages.map((pkg) => (
              <div key={pkg._id} className="flex flex-col justify-between rounded-2xl border border-border bg-card p-5 shadow-sm">
                <div>
                  <span className="inline-block rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary uppercase">
                    {pkg.availabilityMode.replaceAll('_', ' ')}
                  </span>
                  <h3 className="mt-2 font-display text-base font-bold text-foreground">{pkg.title}</h3>
                  <p className="mt-1 text-xs text-muted-foreground">{pkg.destination} · {pkg.durationDays} days</p>
                  <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{pkg.summary}</p>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-border pt-3">
                  <span className="text-sm font-bold text-foreground">
                    Est. ₹{pkg.estimatedPriceInr.toLocaleString('en-IN')}
                  </span>
                  <button
                    type="button"
                    onClick={() => applyPackage(pkg._id)}
                    disabled={submitting || cancelling || !!profileUser || !!cancelTarget}
                    className="rounded-full bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary hover:text-white transition-colors"
                  >
                    Select Package
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {loading ? (
        <div className="flex items-center gap-3 rounded-2xl border border-border bg-card p-8 text-sm text-muted-foreground shadow-sm">
          <Loader2 aria-hidden="true" className="size-5 animate-spin text-primary" />
          Loading bookings...
        </div>
      ) : !user ? (
        <div className="rounded-2xl border border-border bg-card p-8 shadow-sm">
          <div className="flex items-start gap-3">
            <Shield aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
            <div>
              <h2 className="font-display text-lg font-semibold text-foreground">Sign in to manage bookings</h2>
              <p className="mt-1 text-sm text-muted-foreground">Please register or login first to submit and view your saved bookings.</p>
              <div className="mt-4 flex flex-wrap gap-3">
                <Link href="/login" className="inline-flex h-10 items-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary/90">
                  Login
                </Link>
                <Link href="/signup" className="inline-flex h-10 items-center rounded-full border border-border bg-card px-5 text-sm font-semibold text-foreground hover:border-primary/40">
                  Create Account
                </Link>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-5">
          <section className="rounded-2xl border border-border bg-card p-6 shadow-sm lg:col-span-3">
            <h2 className="mb-4 font-display text-lg font-bold text-foreground">New Booking Request</h2>
            <form noValidate onSubmit={handleSubmit} aria-busy={submitting} className="space-y-4">
              <fieldset disabled={submitting || cancelling || !!profileUser || !!cancelTarget} className="min-w-0 space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block sm:col-span-2">
                    <span className="mb-1.5 block text-xs font-semibold text-foreground">Service / Package Name</span>
                    <input
                      type="text"
                      required
                      value={serviceName}
                      onChange={(e) => {
                        setServiceName(e.target.value)
                        setError(null)
                        setStatus(null)
                      }}
                      placeholder="e.g. Kashmir Alpine Escape or Hotel Reservation"
                      className="recovery-input text-sm"
                    />
                  </label>

                  <label className="block">
                    <span className="mb-1.5 block text-xs font-semibold text-foreground">Service Category</span>
                    <select
                      value={serviceCategory}
                      onChange={(e) => setServiceCategory(e.target.value as typeof serviceCategory)}
                      className="recovery-input text-sm"
                    >
                      <option value="holiday">Holiday Package</option>
                      <option value="hotel">Hotel / Stay</option>
                      <option value="transport">Transport</option>
                      <option value="tour">Guided Tour</option>
                      <option value="restaurant">Restaurant</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="mb-1.5 block text-xs font-semibold text-foreground">Travel Date</span>
                    <input
                      type="date"
                      required
                      value={travelDate}
                      onChange={(e) => setTravelDate(e.target.value)}
                      className="recovery-input text-sm"
                    />
                  </label>

                  <label className="block">
                    <span className="mb-1.5 block text-xs font-semibold text-foreground">Pickup / Origin City</span>
                    <input
                      type="text"
                      value={pickupLocation}
                      onChange={(e) => setPickupLocation(e.target.value)}
                      placeholder="e.g. New Delhi"
                      className="recovery-input text-sm"
                    />
                  </label>

                  <label className="block">
                    <span className="mb-1.5 block text-xs font-semibold text-foreground">Destination</span>
                    <input
                      type="text"
                      required
                      value={destination}
                      onChange={(e) => setDestination(e.target.value)}
                      placeholder="e.g. Srinagar & Gulmarg"
                      className="recovery-input text-sm"
                    />
                  </label>

                  <label className="block">
                    <span className="mb-1.5 block text-xs font-semibold text-foreground">Customer Name</span>
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      className="recovery-input text-sm"
                    />
                  </label>

                  <label className="block">
                    <span className="mb-1.5 block text-xs font-semibold text-foreground">Customer Email</span>
                    <input
                      type="email"
                      required
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      className="recovery-input text-sm"
                    />
                  </label>

                  <label className="block">
                    <span className="mb-1.5 block text-xs font-semibold text-foreground">Customer Mobile</span>
                    <input
                      type="tel"
                      required
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      className="recovery-input text-sm"
                    />
                  </label>

                  <label className="block">
                    <span className="mb-1.5 block text-xs font-semibold text-foreground">Travellers Count</span>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      required
                      value={travellerCount}
                      onChange={(e) => setTravellerCount(Math.max(1, Number(e.target.value) || 1))}
                      className="recovery-input text-sm"
                    />
                  </label>
                </div>

                <div className="space-y-2 rounded-xl border border-border bg-muted/30 p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-foreground">Passenger Details (optional)</span>
                    <button type="button" onClick={addPassengerRow} className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
                      <Plus aria-hidden="true" className="size-3.5" /> Add passenger
                    </button>
                  </div>
                  {passengers.map((p, idx) => (
                    <div key={idx} className="grid gap-2 sm:grid-cols-12">
                      <input
                        type="text"
                        placeholder="Passenger name"
                        value={p.name}
                        onChange={(e) =>
                          setPassengers((prev) => prev.map((row, i) => (i === idx ? { ...row, name: e.target.value } : row)))
                        }
                        className="recovery-input text-xs sm:col-span-6"
                      />
                      <input
                        type="number"
                        min={0}
                        max={120}
                        placeholder="Age"
                        value={p.age ?? ''}
                        onChange={(e) =>
                          setPassengers((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, age: e.target.value === '' ? undefined : Number(e.target.value) } : row))
                          )
                        }
                        className="recovery-input text-xs sm:col-span-2"
                      />
                      <select
                        value={p.category}
                        onChange={(e) =>
                          setPassengers((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, category: e.target.value as PassengerInput['category'] } : row
                            )
                          )
                        }
                        className="recovery-input text-xs sm:col-span-3"
                      >
                        <option value="ADULT">Adult</option>
                        <option value="CHILD">Child</option>
                        <option value="INFANT">Infant</option>
                        <option value="SENIOR">Senior</option>
                      </select>
                      {passengers.length > 1 && (
                        <button
                          type="button"
                          aria-label="Remove passenger"
                          onClick={() => removePassengerRow(idx)}
                          className="flex items-center justify-center rounded-lg border border-border text-muted-foreground hover:text-destructive sm:col-span-1"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold text-foreground">Trip Notes</span>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Optional hotel preferences, dietary notes, or special requests"
                    className="recovery-input text-sm"
                  />
                </label>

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
                  disabled={submitting || !!profileUser}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground shadow-[0_8px_20px_-8px_rgb(37_99_235/0.55)] transition hover:bg-primary/90 disabled:opacity-60"
                >
                  {submitting && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}
                  {submitting ? 'Submitting booking...' : 'Submit Booking Request'}
                </button>
              </fieldset>
            </form>
          </section>

          <section className="rounded-2xl border border-border bg-card p-6 shadow-sm lg:col-span-2">
            <h2 className="mb-4 font-display text-lg font-bold text-foreground">Your Saved Bookings</h2>
            {bookings.length === 0 ? (
              <p className="text-xs text-muted-foreground">No bookings submitted yet.</p>
            ) : (
              <ul className="space-y-3">
                {bookings.map((b) => (
                  <li key={b._id} className="rounded-xl border border-border bg-muted/30 p-4 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-primary">{b.bookingCode}</span>
                      <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${b.status === 'PENDING_REVIEW' ? 'border-amber-200 bg-amber-50 text-amber-800' : b.status === 'CONFIRMED_BY_PROVIDER' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : b.status === 'CANCELLED' ? 'border-red-200 bg-red-50 text-red-800' : 'border-border bg-card text-foreground'}`}>
                        {b.status === 'PENDING_REVIEW' ? 'Pending Confirmation' : b.status === 'CONFIRMED_BY_PROVIDER' ? 'Confirmed' : b.status === 'CANCELLED' ? 'Cancelled' : 'Unknown status'}
                      </span>
                    </div>
                    <p className="mt-2 text-sm font-bold text-foreground">{b.serviceName}</p>
                    <p className="mt-1 flex items-center gap-1 text-muted-foreground">
                      <MapPin aria-hidden="true" className="size-3.5" />
                      {b.pickupLocation ? `${b.pickupLocation} → ${b.destination}` : b.destination}
                    </p>
                    <p className="mt-1 flex items-center gap-1 text-muted-foreground">
                      <Calendar aria-hidden="true" className="size-3.5" />
                      {new Date(b.travelDate).toLocaleDateString()} · {b.travellerCount} traveller(s) · Payment: {b.paymentStatus === 'VERIFIED_PAID' ? 'Verified paid' : b.paymentStatus === 'UNPAID' ? 'Unpaid' : b.paymentStatus === 'FAILED' ? 'Failed' : 'Unknown'}
                    </p>
                    <p className="mt-2 text-xs text-muted-foreground">{b.status === 'PENDING_REVIEW' ? 'Awaiting provider confirmation.' : b.status === 'CANCELLED' ? 'This booking is cancelled. Refund status is not available.' : b.status === 'CONFIRMED_BY_PROVIDER' ? 'Confirmed by the provider.' : 'Booking status could not be identified.'}</p>
                    {(b.status === 'PENDING_REVIEW' || b.status === 'CONFIRMED_BY_PROVIDER') && (
                      <button
                        type="button"
                        disabled={submitting || cancelling || !!profileUser || !!cancelTarget}
                        onClick={() => { setCancelError(null); setCancelTarget(b) }}
                        className="mt-3 text-xs font-semibold text-destructive hover:underline"
                      >
                        Cancel request
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
      {cancelTarget && (
        <dialog ref={cancelDialog} aria-labelledby="cancel-booking-title" aria-describedby="cancel-booking-description"
          onCancel={e => { e.preventDefault(); closeCancel() }}
          className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-md max-h-[90dvh] overflow-y-auto rounded-[24px] border border-border bg-card p-6 text-foreground shadow-2xl backdrop:bg-slate-950/50 backdrop:backdrop-blur-sm">
          <div className="mb-4 flex size-12 items-center justify-center rounded-2xl bg-destructive/10 text-destructive"><CircleAlert size={24} aria-hidden="true" /></div>
          <h2 id="cancel-booking-title" className="font-display text-xl font-bold">Cancel booking request?</h2>
          <p id="cancel-booking-description" className="mt-2 text-sm text-muted-foreground">Please confirm that you want to cancel {cancelTarget.serviceName} ({cancelTarget.bookingCode}). Cancellation does not confirm a refund.</p>
          {cancelError && <p role="alert" className="mt-4 rounded-lg bg-destructive/5 p-3 text-sm text-destructive">{cancelError}</p>}
          <div className="mt-6 flex flex-wrap justify-end gap-3" aria-busy={cancelling}>
            <button type="button" autoFocus disabled={cancelling} onClick={closeCancel} className="rounded-full border border-border px-4 py-2 text-sm font-semibold disabled:opacity-50">Keep booking</button>
            <button type="button" disabled={cancelling} onClick={() => void handleCancel()} className="inline-flex items-center gap-2 rounded-full bg-destructive px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
              {cancelling && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}
              {cancelling ? 'Cancelling...' : 'Confirm cancellation'}
            </button>
          </div>
        </dialog>
      )}
      {profileUser && (
        <CompleteProfileModal
          key={profileUser.id}
          user={profileUser}
          onClose={() => setProfileUser(null)}
          onSave={handleProfileSave}
        />
      )}
    </GhoomiAppShell>
  )
}
