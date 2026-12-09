'use client'

import { useEffect, useState, type FormEvent } from 'react'

import { BookingForm, type BookingFormState } from '@/components/booking/BookingForm'
import { BookingsList } from '@/components/booking/BookingsList'
import { PackageSelector } from '@/components/booking/PackageSelector'
import { AuthRequiredCard, LoadingCard } from '@/components/common/FeedbackBanner'
import { useToast } from '@/components/common/ToastProvider'
import { GhoomiAppShell } from '@/components/layout/AppShell'
import { createClientIdempotencyKey } from '@/lib/formatters'
import { authApi } from '@/services/auth-api'
import { ghoomiApi } from '@/services/ghoomi-api'
import type { AuthUser, BookingRecord, PassengerInput, TravelPackage } from '@/types'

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

  const patchForm = (patch: Partial<BookingFormState>) => {
    setForm((prev) => ({ ...prev, ...patch }))
  }

  const applyPackage = (pkgId: string) => {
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

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (submitting) return
    setError(null)
    setStatus(null)
    if (
      !form.serviceName.trim() ||
      !form.travelDate ||
      !form.destination.trim() ||
      !form.customerName.trim() ||
      !form.customerEmail.trim() ||
      !form.customerPhone.trim()
    ) {
      const msg = 'Invalid information. Please check your details.'
      setError(msg)
      showToast({ type: 'error', title: 'Check your details', message: msg })
      return
    }
    setSubmitting(true)

    try {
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

      setBookings((prev) => [res.booking, ...prev])
      const msg = res.message || 'Booking submitted successfully!'
      setStatus(msg)
      showToast({ type: 'success', title: 'Booking submitted', message: msg })
      patchForm({ notes: '' })
      setIdempotencyKey(createClientIdempotencyKey('ghm'))
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Your booking was not completed. Please try again.'
      setError(msg)
      showToast({ type: 'error', title: 'Booking failed', message: msg })
    } finally {
      setSubmitting(false)
    }
  }

  const handleCancel = async (id: string) => {
    try {
      const res = await ghoomiApi.cancelBooking(id)
      setBookings((prev) => prev.map((b) => (b._id === id ? res.booking : b)))
      showToast({ type: 'info', title: 'Booking cancelled', message: res.message || 'Booking cancelled successfully.' })
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to cancel booking.'
      setError(msg)
      showToast({ type: 'error', title: 'Cancel failed', message: msg })
    }
  }

  return (
    <GhoomiAppShell
      title="Trip & Service Bookings"
      subtitle="Submit a travel booking request and track saved reservations. Bookings remain pending review until confirmed by an authorized provider."
    >
      <PackageSelector packages={packages} onSelect={applyPackage} />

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
          <BookingsList bookings={bookings} onCancel={handleCancel} />
        </div>
      )}
    </GhoomiAppShell>
  )
}
