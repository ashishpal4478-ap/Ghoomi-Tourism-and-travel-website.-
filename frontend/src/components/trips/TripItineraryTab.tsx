'use client'

import { ArrowDown, ArrowUp, Clock, Loader2, MapPin, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { FeedbackBanner } from '@/components/common/FeedbackBanner'
import { useToast } from '@/components/common/ToastProvider'
import { formatMinorInr } from '@/lib/formatters'
import {
  ghoomiApi,
  type ItineraryCategory,
  type ItineraryDayRecord,
  type ItineraryItemRecord,
  type PlaceRecord,
  type TripRecord,
} from '@/services/ghoomi-api'

const ITEM_CATEGORIES: ItineraryCategory[] = ['ATTRACTION', 'RESTAURANT', 'ACTIVITY', 'TRANSIT', 'STAY', 'OTHER']

export function TripItineraryTab({
  trip,
  onChanged,
}: {
  trip: TripRecord
  onChanged: () => void
}) {
  const { showToast } = useToast()
  const days: ItineraryDayRecord[] = trip.days || []
  const [activeDayId, setActiveDayId] = useState(days[0]?.id || '')
  const [items, setItems] = useState<ItineraryItemRecord[]>([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Optional catalog places for linked destination
  const [catalogPlaces, setCatalogPlaces] = useState<PlaceRecord[]>([])
  const [selectedPlaceId, setSelectedPlaceId] = useState('')
  const [category, setCategory] = useState<ItineraryCategory>('ACTIVITY')
  const [title, setTitle] = useState('')
  const [plannedStart, setPlannedStart] = useState('')
  const [plannedEnd, setPlannedEnd] = useState('')
  const [estimateInr, setEstimateInr] = useState('0')
  const [notes, setNotes] = useState('')

  useEffect(() => {
    if (!days.some((d) => d.id === activeDayId)) {
      setActiveDayId(days[0]?.id || '')
    }
  }, [days, activeDayId])

  useEffect(() => {
    if (!trip.destinationId) {
      setCatalogPlaces([])
      return
    }
    let active = true
    ghoomiApi
      .getDestinationPlaces(trip.destinationId, { limit: 50 })
      .then((res) => {
        if (active) setCatalogPlaces(res.places || [])
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [trip.destinationId])

  useEffect(() => {
    if (!activeDayId) {
      setItems([])
      return
    }
    let active = true
    setLoading(true)
    setError(null)
    ghoomiApi
      .getItineraryItems(trip.id, activeDayId)
      .then((res) => {
        if (active) setItems(res.items || [])
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load itinerary items.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [trip.id, activeDayId])

  const handleCatalogPick = (placeId: string) => {
    setSelectedPlaceId(placeId)
    const found = catalogPlaces.find((p) => p.id === placeId)
    if (found) {
      setTitle(found.name)
      setEstimateInr(String(Math.round((found.estimatedCostMinor || 0) / 100)))
      if (ITEM_CATEGORIES.includes(found.category as ItineraryCategory)) {
        setCategory(found.category as ItineraryCategory)
      }
    }
  }

  const reloadItems = async (dayId: string) => {
    const res = await ghoomiApi.getItineraryItems(trip.id, dayId)
    setItems(res.items || [])
  }

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault()
    if (!activeDayId || saving) return
    if (!title.trim() && !selectedPlaceId) {
      setError('Enter a stop title or select a catalog place.')
      return
    }
    setSaving(true)
    setError(null)
    try {
      const parsedInr = Number(estimateInr)
      const estimateMinor = Number.isFinite(parsedInr) && parsedInr >= 0 ? Math.round(parsedInr * 100) : 0
      await ghoomiApi.addItineraryItem(trip.id, activeDayId, {
        ...(selectedPlaceId ? { placeId: selectedPlaceId } : {}),
        category,
        title: title.trim() || undefined,
        plannedStart: plannedStart.trim(),
        plannedEnd: plannedEnd.trim(),
        notes: notes.trim(),
        estimateMinor,
      })
      await reloadItems(activeDayId)
      onChanged()
      setSelectedPlaceId('')
      setTitle('')
      setPlannedStart('')
      setPlannedEnd('')
      setEstimateInr('0')
      setNotes('')
      showToast({ type: 'success', title: 'Stop added', message: 'Itinerary updated.' })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add itinerary stop.')
    } finally {
      setSaving(false)
    }
  }

  const handleMove = async (item: ItineraryItemRecord, delta: -1 | 1) => {
    const targetOrder = item.itemOrder + delta
    if (targetOrder < 1 || targetOrder > items.length) return
    try {
      await ghoomiApi.updateItineraryItem(trip.id, activeDayId, item.id, { itemOrder: targetOrder })
      await reloadItems(activeDayId)
      onChanged()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reorder stop.')
    }
  }

  const handleDelete = async (itemId: string) => {
    try {
      await ghoomiApi.deleteItineraryItem(trip.id, activeDayId, itemId)
      await reloadItems(activeDayId)
      onChanged()
      showToast({ type: 'info', title: 'Stop removed', message: 'Itinerary stop deleted.' })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove stop.')
    }
  }

  const activeDay = days.find((d) => d.id === activeDayId)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {days.map((day) => (
          <button
            key={day.id}
            type="button"
            onClick={() => setActiveDayId(day.id)}
            className={`rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
              day.id === activeDayId
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'border border-border bg-card text-muted-foreground hover:text-foreground'
            }`}
          >
            {day.title} ({day.dayDate})
          </button>
        ))}
      </div>

      <FeedbackBanner error={error} status={null} />

      <div className="grid gap-6 lg:grid-cols-5">
        <form onSubmit={handleAdd} className="space-y-3 rounded-2xl border border-border bg-card p-5 shadow-sm lg:col-span-2">
          <h3 className="font-display text-base font-bold text-foreground">
            Add Stop {activeDay ? `to ${activeDay.title}` : ''}
          </h3>

          {catalogPlaces.length > 0 && (
            <label className="block text-xs">
              <span className="mb-1 block font-semibold">Quick Pick from Catalog Place (Optional)</span>
              <select
                value={selectedPlaceId}
                onChange={(e) => handleCatalogPick(e.target.value)}
                className="recovery-input text-xs"
              >
                <option value="">— Custom stop —</option>
                {catalogPlaces.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.category})
                  </option>
                ))}
              </select>
            </label>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs">
              <span className="mb-1 block font-semibold">Category</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ItineraryCategory)}
                className="recovery-input text-xs"
              >
                {ITEM_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs">
              <span className="mb-1 block font-semibold">Est. Cost (INR)</span>
              <input
                type="number"
                min={0}
                step="1"
                value={estimateInr}
                onChange={(e) => setEstimateInr(e.target.value)}
                className="recovery-input text-xs"
              />
            </label>
          </div>

          <label className="block text-xs">
            <span className="mb-1 block font-semibold">Stop Title</span>
            <input
              type="text"
              required={!selectedPlaceId}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Amber Fort Visit or Check-in"
              className="recovery-input text-xs"
            />
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs">
              <span className="mb-1 block font-semibold">Start Time</span>
              <input
                type="text"
                value={plannedStart}
                onChange={(e) => setPlannedStart(e.target.value)}
                placeholder="09:30"
                className="recovery-input text-xs"
              />
            </label>
            <label className="block text-xs">
              <span className="mb-1 block font-semibold">End Time</span>
              <input
                type="text"
                value={plannedEnd}
                onChange={(e) => setPlannedEnd(e.target.value)}
                placeholder="12:00"
                className="recovery-input text-xs"
              />
            </label>
          </div>

          <label className="block text-xs">
            <span className="mb-1 block font-semibold">Notes</span>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Tickets, local tips, or meeting point..."
              className="recovery-input text-xs"
            />
          </label>

          <button
            type="submit"
            disabled={saving || !activeDayId}
            className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-full bg-primary text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
          >
            {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Plus className="size-3.5" />}
            Add to Day
          </button>
        </form>

        <div className="space-y-3 rounded-2xl border border-border bg-card p-5 shadow-sm lg:col-span-3">
          <h3 className="font-display text-base font-bold text-foreground">
            {activeDay ? `${activeDay.title} Schedule` : 'Day Schedule'}
          </h3>
          {loading ? (
            <p className="text-xs text-muted-foreground">Loading itinerary items...</p>
          ) : items.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
              No stops scheduled for this day yet. Add an activity or place using the form.
            </div>
          ) : (
            <ol className="space-y-3">
              {items.map((item, idx) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-border bg-muted/30 p-3.5 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="flex size-5 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">
                        {item.itemOrder}
                      </span>
                      <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">
                        {item.category}
                      </span>
                      <strong className="text-sm text-foreground">{item.title}</strong>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
                      {(item.plannedStart || item.plannedEnd) && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="size-3" />
                          {item.plannedStart || '—'} – {item.plannedEnd || '—'}
                        </span>
                      )}
                      {item.placeId && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="size-3" /> Linked catalog place
                        </span>
                      )}
                      <span className="font-semibold text-foreground">
                        Est. {formatMinorInr(item.estimateMinor)}
                      </span>
                    </div>
                    {item.notes && <p className="text-muted-foreground">{item.notes}</p>}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => void handleMove(item, -1)}
                      aria-label={`Move ${item.title} up`}
                      className="rounded-lg border border-border bg-background p-1.5 hover:bg-muted disabled:opacity-40"
                    >
                      <ArrowUp className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === items.length - 1}
                      onClick={() => void handleMove(item, 1)}
                      aria-label={`Move ${item.title} down`}
                      className="rounded-lg border border-border bg-background p-1.5 hover:bg-muted disabled:opacity-40"
                    >
                      <ArrowDown className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(item.id)}
                      aria-label={`Delete ${item.title}`}
                      className="rounded-lg border border-border bg-background p-1.5 text-destructive hover:bg-destructive/10"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </div>
  )
}
