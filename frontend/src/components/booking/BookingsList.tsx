'use client'

import { Calendar, MapPin } from 'lucide-react'
import type { BookingRecord } from '@/types'

export function BookingsList({
  bookings,
  onCancel,
}: {
  bookings: BookingRecord[]
  onCancel: (id: string) => void
}) {
  return (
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
                <span className="rounded-full border border-border bg-card px-2.5 py-0.5 text-[11px] font-semibold text-foreground">
                  {b.status.replaceAll('_', ' ')}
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
                {b.paymentStatus}
              </p>
              {b.status !== 'CANCELLED' && (
                <button
                  type="button"
                  onClick={() => onCancel(b._id)}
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
  )
}
