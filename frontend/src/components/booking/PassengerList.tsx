'use client'

import { Plus, Trash2 } from 'lucide-react'
import { PASSENGER_CATEGORY_OPTIONS } from '@/constants/travel'
import type { PassengerInput } from '@/types'

export function PassengerList({
  passengers,
  onAdd,
  onRemove,
  onChange,
}: {
  passengers: PassengerInput[]
  onAdd: () => void
  onRemove: (idx: number) => void
  onChange: (idx: number, patch: Partial<PassengerInput>) => void
}) {
  return (
    <div className="space-y-2 rounded-xl border border-border bg-muted/30 p-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-foreground">Passenger Details (optional)</span>
        <button
          type="button"
          onClick={onAdd}
          className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
        >
          <Plus aria-hidden="true" className="size-3.5" /> Add passenger
        </button>
      </div>

      {passengers.map((p, idx) => (
        <div key={idx} className="grid gap-2 sm:grid-cols-12">
          <input
            type="text"
            placeholder="Passenger name"
            value={p.name}
            onChange={(e) => onChange(idx, { name: e.target.value })}
            className="recovery-input text-xs sm:col-span-6"
          />
          <input
            type="number"
            min={0}
            max={120}
            placeholder="Age"
            value={p.age ?? ''}
            onChange={(e) => onChange(idx, { age: Number(e.target.value) || 0 })}
            className="recovery-input text-xs sm:col-span-2"
          />
          <select
            value={p.category}
            onChange={(e) => onChange(idx, { category: e.target.value as PassengerInput['category'] })}
            className="recovery-input text-xs sm:col-span-3"
          >
            {PASSENGER_CATEGORY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          {passengers.length > 1 && (
            <button
              type="button"
              aria-label="Remove passenger"
              onClick={() => onRemove(idx)}
              className="flex items-center justify-center rounded-lg border border-border text-muted-foreground hover:text-destructive sm:col-span-1"
            >
              <Trash2 className="size-3.5" />
            </button>
          )}
        </div>
      ))}
    </div>
  )
}
