'use client'

import { CircleAlert, Loader2 } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'

import { CompleteProfileModal } from '@/components/auth/complete-profile-modal'
import { BookingForm, type BookingFormState } from '@/components/booking/BookingForm'
import { BookingsList } from '@/components/booking/BookingsList'
import { PackageSelector } from '@/components/booking/PackageSelector'
import { AuthRequiredCard, LoadingCard } from '@/components/common/FeedbackBanner'
import { useToast } from '@/components/common/ToastProvider'
import { GhoomiAppShell } from '@/components/layout/AppShell'
import { isProfileComplete } from '@/lib/auth-navigation'
import { createClientIdempotencyKey } from '@/lib/formatters'
import { authApi } from '@/services/auth-api'
import { ghoomiApi } from '@/services/ghoomi-api'
import type { AuthUser, BookingRecord, PassengerInput, ProfileCompletionInput, TravelPackage } from '@/types'

const INITIAL_FORM: BookingFormState = {
  serviceName: '',
  serviceCategory: 'holiday',
  customerName: '',
  customerEmail: '',
  customerPhone: '',
  travelDate: '',
  pickupLocation: '',
  destination: '',
  travellerCount: 1,
  passengers: [{ name: '', age: 28, category: 'ADULT' }],
  notes: '',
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
  const [selectedPackageId, setSelectedPackageId] = useState('')
  const [idempotencyKey, setIdempotencyKey] = useState(() => createClientIdempotencyKey('ghm'))
  const [form, setForm] = useState<BookingFormState>(INITIAL_FORM)
  const [error, setError] = useState<string | null>(null)
  const [status, setStatus] = useState<string | null>(null)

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
          setForm((prev) => ({
            ...prev,
            customerName: meRes.user.name || '',
            customerEmail: meRes.user.email || '',
            customerPhone: meRes.user.phone || '',
          }))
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
    return () => {
      if (dialog?.open) dialog.close()
    }
  }, [cancelTarget])

  const patchForm = (patch: Partial<BookingFormState>) => {
    setForm((prev) => ({ ...prev, ...patch }))
  }

  const applyPackage = (pkgId: string) => {
    if (submissionLock.current || cancellationLock.current) return
    setSelectedPackageId(pkgId)
    const found = packages.find((p) => p._id === pkgId)
    if (found) {
      patchForm({
        serviceName: found.title,
        serviceCategory: found.category,
        destination: found.destination,
      })
      showToast({ type: 'info', title: 'Package selected', message: `${found.title} pre-filled in booking form.` })
    }
  }

  const addPassengerRow = () => {
    if (form.passengers.length >= 10) return
    patchForm({ passengers: [...form.passengers, { name: '', age: 25, category: 'ADULT' }] })
  }

  const removePassengerRow = (idx: number) => {
    patchForm({ passengers: form.passengers.filter((_, i) => i !== idx) })
  }

  const changePassengerRow = (idx: number, patch: Partial<PassengerInput>) => {
    patchForm({
      passengers: form.passengers.map((row, i) => (i === idx ? { ...row, ...patch } : row)),
    })
  }

  const handleProfileSave = async (details: ProfileCompletionInput) => {
    if (!profileUser) throw new Error('No profile selected.')
    const { user: current } = await authApi.me({ bypassCache: true })
    if (current.id !== profileUser.id || current.role !== 'USER' || current.isActive !== true) {
      throw new Error('Your session has changed. Please sign in again.')
    }
    const updated = await ghoomiApi.completeProfile(details)
    if (updated.id !== profileUser.id || !isProfileComplete(updated)) {
      throw new Error('Profile completion could not be verified.')
    }
    setUser(updated)
    patchForm({
      customerName: updated.name || '',
      customerEmail: updated.email || '',
      customerPhone: updated.phone || '',
    })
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
      const { user: current } = await authApi.me({ bypassCache: true })
      if (current.id !== user.id || current.isActive !== true || current.role !== 'USER') {
        throw new Error('Your account or session is not authorized for booking. Please sign in again.')
      }
      setUser(current)

      if (!isProfileComplete(current)) {
        setProfileUser(current)
        return
      }

      if (
        !form.serviceName.trim() ||
        !form.travelDate ||
        !form.destination.trim() ||
        !form.customerName.trim() ||
        !form.customerEmail.trim() ||
        !form.customerPhone.trim()
      ) {
        throw new Error('Invalid information. Please check your details.')
      }

      const cleanedPassengers = form.passengers
        .map((p) => ({ ...p, name: p.name.trim() }))
        .filter((p) => p.name.length > 0)

      const res = await ghoomiApi.createBooking({
        packageId: selectedPackageId || undefined,
        serviceName: form.serviceName.trim(),
        serviceCategory: form.serviceCategory,
        customerName: form.customerName.trim(),
        customerEmail: form.customerEmail.trim().toLowerCase(),
        customerPhone: form.customerPhone.trim(),
        travelDate: form.travelDate,
        pickupLocation: form.pickupLocation.trim(),
        destination: form.destination.trim(),
        travellerCount: form.travellerCount,
        passengers: cleanedPassengers,
        notes: form.notes.trim(),
        idempotencyKey,
      })

      setBookings((prev) => [res.booking, ...prev.filter((b) => b._id !== res.booking._id)])
      const msg = res.idempotentReplay
        ? `Booking request ${res.booking.bookingCode} was already recorded. Status: ${res.booking.status.replaceAll('_', ' ')}. Payment: ${res.booking.paymentStatus.replaceAll('_', ' ')}.`
        : `Booking request ${res.booking.bookingCode} submitted. Status: ${res.booking.status.replaceAll('_', ' ')}. Payment: ${res.booking.paymentStatus.replaceAll('_', ' ')}.`
      setStatus(msg)
      showToast({
        type: 'success',
        title: res.idempotentReplay ? 'Existing booking confirmed' : 'Booking submitted',
        message: msg,
      })
      patchForm({ notes: '' })
      setIdempotencyKey(createClientIdempotencyKey('ghm'))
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

  const requestCancelById = (id: string) => {
    const found = bookings.find((b) => b._id === id)
    if (!found) return
    setCancelError(null)
    setCancelTarget(found)
  }

  const handleCancel = async () => {
    if (!cancelTarget || !user || cancellationLock.current || submissionLock.current) return
    const id = cancelTarget._id
    cancellationLock.current = true
    setCancelling(true)
    setCancelError(null)
    try {
      const { user: current } = await authApi.me({ bypassCache: true })
      if (current.id !== user.id || current.isActive !== true || current.role !== 'USER') {
        throw new Error('Your session has changed. Please sign in again.')
      }
      const res = await ghoomiApi.cancelBooking(id)
      if (res.booking._id !== id || res.booking.status !== 'CANCELLED') {
        throw new Error('Cancellation was not confirmed by the server. Please check your booking status.')
      }
      setBookings((prev) => prev.map((b) => (b._id === id ? res.booking : b)))
      setCancelTarget(null)
      showToast({
        type: 'success',
        title: 'Booking cancelled',
        message: `Booking ${res.booking.bookingCode} has been cancelled.`,
      })
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to cancel booking.'
      setCancelError(msg)
      showToast({ type: 'error', title: 'Cancel failed', message: msg })
    } finally {
      cancellationLock.current = false
      setCancelling(false)
    }
  }

  const formLocked = submitting || cancelling || Boolean(profileUser) || Boolean(cancelTarget)

  return (
    <GhoomiAppShell
      title="Trip & Service Bookings"
      subtitle="Submit a travel booking request and track saved reservations. Bookings remain pending review until confirmed by an authorized provider."
    >
      <PackageSelector packages={packages} disabled={formLocked} onSelect={applyPackage} />

      {loading ? (
        <LoadingCard message="Loading bookings..." />
      ) : !user ? (
        <AuthRequiredCard
          title="Sign in to manage bookings"
          message="Please register or login first to submit and view your saved bookings."
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-5">
          <BookingForm
            form={form}
            submitting={submitting}
            disabled={formLocked}
            error={error}
            status={status}
            onPatch={patchForm}
            onClearFeedback={() => {
              setError(null)
              setStatus(null)
            }}
            onAddPassenger={addPassengerRow}
            onRemovePassenger={removePassengerRow}
            onChangePassenger={changePassengerRow}
            onSubmit={handleSubmit}
          />
          <BookingsList bookings={bookings} disabled={formLocked} onCancel={requestCancelById} />
        </div>
      )}

      {cancelTarget && (
        <dialog
          ref={cancelDialog}
          aria-labelledby="cancel-booking-title"
          aria-describedby="cancel-booking-description"
          onCancel={(e) => {
            e.preventDefault()
            closeCancel()
          }}
          className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-md max-h-[90dvh] overflow-y-auto rounded-[24px] border border-border bg-card p-6 text-foreground shadow-2xl backdrop:bg-slate-950/50 backdrop:backdrop-blur-sm"
        >
          <div className="mb-4 flex size-12 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
            <CircleAlert size={24} aria-hidden="true" />
          </div>
          <h2 id="cancel-booking-title" className="font-display text-xl font-bold">
            Cancel booking request?
          </h2>
          <p id="cancel-booking-description" className="mt-2 text-sm text-muted-foreground">
            Please confirm that you want to cancel {cancelTarget.serviceName} ({cancelTarget.bookingCode}).
            Cancellation does not confirm a refund.
          </p>
          {cancelError && (
            <p role="alert" className="mt-4 rounded-lg bg-destructive/5 p-3 text-sm text-destructive">
              {cancelError}
            </p>
          )}
          <div className="mt-6 flex flex-wrap justify-end gap-3" aria-busy={cancelling}>
            <button
              type="button"
              autoFocus
              disabled={cancelling}
              onClick={closeCancel}
              className="rounded-full border border-border px-4 py-2 text-sm font-semibold disabled:opacity-50"
            >
              Keep booking
            </button>
            <button
              type="button"
              disabled={cancelling}
              onClick={() => void handleCancel()}
              className="inline-flex items-center gap-2 rounded-full bg-destructive px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
            >
              {cancelling && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}
              {cancelling ? 'Cancelling...' : 'Confirm cancellation'}
            </button>
          </div>
        </dialog>
      )}

      {profileUser && (
        <CompleteProfileModal
          user={profileUser}
          onClose={() => setProfileUser(null)}
          onSave={handleProfileSave}
        />
      )}
    </GhoomiAppShell>
  )
}
