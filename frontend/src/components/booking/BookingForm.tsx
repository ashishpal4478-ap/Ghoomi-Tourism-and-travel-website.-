'use client'

import { Loader2 } from 'lucide-react'
import type { FormEvent } from 'react'

import { FeedbackBanner } from '@/components/common/FeedbackBanner'
import { SERVICE_CATEGORY_OPTIONS } from '@/constants/travel'
import type { PassengerInput } from '@/types'

import { PassengerList } from './PassengerList'

export type BookingFormState = {
  serviceName: string
  serviceCategory: 'holiday' | 'hotel' | 'transport' | 'tour' | 'restaurant'
  customerName: string
  customerEmail: string
  customerPhone: string
  travelDate: string
  pickupLocation: string
  destination: string
  travellerCount: number
  passengers: PassengerInput[]
  notes: string
}

export function BookingForm({
  form,
  submitting,
  disabled = false,
  error,
  status,
  onPatch,
  onClearFeedback,
  onAddPassenger,
  onRemovePassenger,
  onChangePassenger,
  onSubmit,
}: {
  form: BookingFormState
  submitting: boolean
  disabled?: boolean
  error: string | null
  status: string | null
  onPatch: (patch: Partial<BookingFormState>) => void
  onClearFeedback: () => void
  onAddPassenger: () => void
  onRemovePassenger: (idx: number) => void
  onChangePassenger: (idx: number, patch: Partial<PassengerInput>) => void
  onSubmit: (e: FormEvent<HTMLFormElement>) => void
}) {
  return (
    <section className="rounded-2xl border border-border bg-card p-6 shadow-sm lg:col-span-3">
      <h2 className="mb-4 font-display text-lg font-bold text-foreground">New Booking Request</h2>
      <form noValidate onSubmit={onSubmit} aria-busy={submitting} className="space-y-4">
        <fieldset disabled={submitting || disabled} className="min-w-0 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block sm:col-span-2">
            <span className="mb-1.5 block text-xs font-semibold text-foreground">Service / Package Name</span>
            <input
              type="text"
              required
              value={form.serviceName}
              onChange={(e) => {
                onPatch({ serviceName: e.target.value })
                onClearFeedback()
              }}
              placeholder="e.g. Kashmir Alpine Escape or Hotel Reservation"
              className="recovery-input text-sm"
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-foreground">Service Category</span>
            <select
              value={form.serviceCategory}
              onChange={(e) =>
                onPatch({ serviceCategory: e.target.value as BookingFormState['serviceCategory'] })
              }
              className="recovery-input text-sm"
            >
              {SERVICE_CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-foreground">Travel Date</span>
            <input
              type="date"
              required
              value={form.travelDate}
              onChange={(e) => onPatch({ travelDate: e.target.value })}
              className="recovery-input text-sm"
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-foreground">Pickup / Origin City</span>
            <input
              type="text"
              value={form.pickupLocation}
              onChange={(e) => onPatch({ pickupLocation: e.target.value })}
              placeholder="e.g. New Delhi"
              className="recovery-input text-sm"
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-foreground">Destination</span>
            <input
              type="text"
              required
              value={form.destination}
              onChange={(e) => onPatch({ destination: e.target.value })}
              placeholder="e.g. Srinagar & Gulmarg"
              className="recovery-input text-sm"
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-foreground">Customer Name</span>
            <input
              type="text"
              required
              value={form.customerName}
              onChange={(e) => onPatch({ customerName: e.target.value })}
              className="recovery-input text-sm"
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-foreground">Customer Email</span>
            <input
              type="email"
              required
              value={form.customerEmail}
              onChange={(e) => onPatch({ customerEmail: e.target.value })}
              className="recovery-input text-sm"
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-foreground">Customer Mobile</span>
            <input
              type="tel"
              required
              value={form.customerPhone}
              onChange={(e) => onPatch({ customerPhone: e.target.value })}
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
              value={form.travellerCount}
              onChange={(e) => onPatch({ travellerCount: Math.max(1, Number(e.target.value) || 1) })}
              className="recovery-input text-sm"
            />
          </label>
        </div>

        <PassengerList
          passengers={form.passengers}
          onAdd={onAddPassenger}
          onRemove={onRemovePassenger}
          onChange={onChangePassenger}
        />

        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold text-foreground">Trip Notes</span>
          <textarea
            rows={2}
            value={form.notes}
            onChange={(e) => onPatch({ notes: e.target.value })}
            placeholder="Optional hotel preferences, dietary notes, or special requests"
            className="recovery-input text-sm"
          />
        </label>

        <FeedbackBanner error={error} status={status} />

        <button
          type="submit"
          disabled={submitting || disabled}
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground shadow-[0_8px_20px_-8px_rgb(37_99_235/0.55)] transition hover:bg-primary/90 disabled:opacity-60"
        >
          {submitting && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}
          {submitting ? 'Submitting booking...' : 'Submit Booking Request'}
        </button>
        </fieldset>
      </form>
    </section>
  )
}
