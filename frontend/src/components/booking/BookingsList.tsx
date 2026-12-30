'use client'

import { Calendar, MapPin } from 'lucide-react'
import type { BookingRecord } from '@/types'

function statusBadge(status: BookingRecord['status']) {
  if (status === 'PENDING_REVIEW') {
    return {
      label: 'Pending Confirmation',
      note: 'Awaiting provider confirmation.',
      cls: 'border-amber-200 bg-amber-50 text-amber-800',
    }
  }
  if (status === 'CONFIRMED_BY_PROVIDER') {
    return {
      label: 'Confirmed',
      note: 'Confirmed by the provider.',
      cls: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    }
  }
  if (status === 'CANCELLED') {
    return {
      label: 'Cancelled',
      note: 'This booking is cancelled. Refund status is not available.',
      cls: 'border-red-200 bg-red-50 text-red-800',
    }
  }
  return {
    label: 'Unknown status',
    note: 'Booking status could not be identified.',
    cls: 'border-border bg-card text-foreground',
  }
}

function paymentLabel(paymentStatus: BookingRecord['paymentStatus']) {
  if (paymentStatus === 'VERIFIED_PAID') return 'Verified paid'
  if (paymentStatus === 'UNPAID') return 'Unpaid'
  if (paymentStatus === 'FAILED') return 'Failed'
  return 'Unknown'
}

export function BookingsList({
  bookings,
  disabled = false,
  onCancel,
}: {
  bookings: BookingRecord[]
  disabled?: boolean
  onCancel: (id: string) => void
}) {
  return (
    <section className="rounded-2xl border border-border bg-card p-6 shadow-sm lg:col-span-2">
      <h2 className="mb-4 font-display text-lg font-bold text-foreground">Your Saved Bookings</h2>
      {bookings.length === 0 ? (
        <p className="text-xs text-muted-foreground">No bookings submitted yet.</p>
      ) : (
        <ul className="space-y-3">
          {bookings.map((b) => {
            const badge = statusBadge(b.status)
            return (
              <li key={b._id} className="rounded-xl border border-border bg-muted/30 p-4 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-primary">{b.bookingCode}</span>
                  <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badge.cls}`}>
                    {badge.label}
                  </span>
                </div>
                <p className="mt-2 text-sm font-bold text-foreground">{b.serviceName}</p>
                <p className="mt-1 flex items-center gap-1 text-muted-foreground">
                  <MapPin aria-hidden="true" className="size-3.5" />
                  {b.pickupLocation ? `${b.pickupLocation} → ${b.destination}` : b.destination}
                </p>
                <p className="mt-1 flex items-center gap-1 text-muted-foreground">
                  <Calendar aria-hidden="true" className="size-3.5" />
                  {new Date(b.travelDate).toLocaleDateString()} · {b.travellerCount} traveller(s) · Payment:{' '}
                  {paymentLabel(b.paymentStatus)}
                </p>
                <p className="mt-2 text-xs text-muted-foreground">{badge.note}</p>
                {(b.status === 'PENDING_REVIEW' || b.status === 'CONFIRMED_BY_PROVIDER') && (
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onCancel(b._id)}
                    className="mt-3 text-xs font-semibold text-destructive hover:underline disabled:opacity-50"
                  >
                    Cancel request
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
