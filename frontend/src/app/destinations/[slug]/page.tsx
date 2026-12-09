'use client'

import { ArrowLeft, CalendarPlus, ExternalLink, Loader2, MapPin, PlusCircle, Route, Search } from 'lucide-react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useEffect, useState, type FormEvent } from 'react'
import { FeedbackBanner, LoadingCard } from '@/components/common/FeedbackBanner'
import { useToast } from '@/components/common/ToastProvider'
import { GhoomiAppShell } from '@/components/layout/AppShell'
import { useSessionUser } from '@/hooks/useSessionUser'
import { formatMinorInr } from '@/lib/formatters'
import {
  ghoomiApi,
  type DestinationRecord,
  type PaginationMeta,
  type PlaceCategory,
  type PlaceRecord,
  type TripRecord,
} from '@/services/ghoomi-api'

const CATEGORIES: Array<PlaceCategory | ''> = ['', 'ATTRACTION', 'RESTAURANT', 'ACTIVITY', 'OTHER']

function safeExternalUrl(url: string): string | null {
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null
  } catch {
    return null
  }
}

export default function DestinationDetailPage() {
  const params = useParams<{ slug: string }>()
  const slug = typeof params?.slug === 'string' ? params.slug : ''
  const { showToast } = useToast()
  const { user } = useSessionUser(slug)

  const [destination, setDestination] = useState<DestinationRecord | null>(null)
  const [places, setPlaces] = useState<PlaceRecord[]>([])
  const [pagination, setPagination] = useState<PaginationMeta | null>(null)
  const [category, setCategory] = useState<PlaceCategory | ''>('')
  const [queryInput, setQueryInput] = useState('')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<'name' | 'cost_asc' | 'cost_desc'>('name')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [placesLoading, setPlacesLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Add to trip day state
  const [selectedPlace, setSelectedPlace] = useState<PlaceRecord | null>(null)
  const [trips, setTrips] = useState<TripRecord[]>([])
  const [selectedTripId, setSelectedTripId] = useState('')
  const [selectedTripDetail, setSelectedTripDetail] = useState<TripRecord | null>(null)
  const [selectedDayId, setSelectedDayId] = useState('')
  const [addingToTrip, setAddingToTrip] = useState(false)
  const [tripActionError, setTripActionError] = useState<string | null>(null)

  useEffect(() => {
    if (!slug) return
    let active = true
    setLoading(true)
    setError(null)
    ghoomiApi
      .getDestinationBySlug(slug)
      .then((res) => {
        if (active) setDestination(res.destination)
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Destination not found.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [slug])

  useEffect(() => {
    if (!destination?.id) return
    let active = true
    setPlacesLoading(true)
    ghoomiApi
      .getDestinationPlaces(destination.id, {
        category: category || undefined,
        query: query || undefined,
        sort,
        page,
        limit: 12,
      })
      .then((res) => {
        if (!active) return
        setPlaces(res.places || [])
        setPagination(res.pagination || null)
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load destination places.')
      })
      .finally(() => {
        if (active) setPlacesLoading(false)
      })
    return () => {
      active = false
    }
  }, [destination?.id, category, query, sort, page])

  const openAddToTrip = async (place: PlaceRecord) => {
    setSelectedPlace(place)
    setTripActionError(null)
    if (!user) return
    try {
      const res = await ghoomiApi.getTrips()
      const list = res.trips || []
      setTrips(list)
      if (list.length > 0) {
        const firstId = list[0].id
        setSelectedTripId(firstId)
        const detail = await ghoomiApi.getTripById(firstId)
        setSelectedTripDetail(detail.trip)
        setSelectedDayId(detail.trip.days?.[0]?.id || '')
      }
    } catch (err) {
      setTripActionError(err instanceof Error ? err.message : 'Could not load your saved trips.')
    }
  }

  const handleTripSelectChange = async (tripId: string) => {
    setSelectedTripId(tripId)
    setSelectedTripDetail(null)
    setSelectedDayId('')
    if (!tripId) return
    try {
      const detail = await ghoomiApi.getTripById(tripId)
      setSelectedTripDetail(detail.trip)
      setSelectedDayId(detail.trip.days?.[0]?.id || '')
    } catch (err) {
      setTripActionError(err instanceof Error ? err.message : 'Unable to load trip days.')
    }
  }

  const handleAddPlaceToDay = async (e: FormEvent) => {
    e.preventDefault()
    if (!selectedPlace || !selectedTripId || !selectedDayId || addingToTrip) return
    setAddingToTrip(true)
    setTripActionError(null)
    try {
      await ghoomiApi.addItineraryItem(selectedTripId, selectedDayId, {
        placeId: selectedPlace.id,
        title: selectedPlace.name,
        estimateMinor: selectedPlace.estimatedCostMinor || 0,
      })
      showToast({
        type: 'success',
        title: 'Added to itinerary',
        message: `${selectedPlace.name} added to your trip day.`,
      })
      setSelectedPlace(null)
    } catch (err) {
      setTripActionError(err instanceof Error ? err.message : 'Unable to add place to itinerary.')
    } finally {
      setAddingToTrip(false)
    }
  }

  return (
    <GhoomiAppShell
      title={destination ? destination.name : 'Destination Guide'}
      subtitle={
        destination?.summary ||
        'Explore curated attractions, food spots, and activities with transparent indicative cost estimates.'
      }
    >
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/destinations"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
        >
          <ArrowLeft className="size-3.5" />
          Back to Destinations
        </Link>
        {destination && (
          <Link
            href={`/trips?destination=${encodeURIComponent(destination.slug)}`}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
          >
            <Route className="size-3.5" />
            Plan a Trip to {destination.name}
          </Link>
        )}
      </div>

      <FeedbackBanner error={error} status={null} />

      {loading ? (
        <LoadingCard message="Loading destination details..." />
      ) : !destination ? null : (
        <div className="space-y-6">
          <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
            <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-3 py-1 font-semibold text-primary">
                <MapPin className="size-3.5" />
                {destination.stateRegion || destination.countryCode}
              </span>
              {destination.contentSource && <span>Source: {destination.contentSource}</span>}
              {destination.imageLicenseRef && <span>Attribution: {destination.imageLicenseRef}</span>}
              {destination.latitude !== null && destination.longitude !== null && (
                <span>
                  Coords: {destination.latitude.toFixed(3)}, {destination.longitude.toFixed(3)}
                </span>
              )}
            </div>
          </section>

          <form
            onSubmit={(e) => {
              e.preventDefault()
              setPage(1)
              setQuery(queryInput.trim())
            }}
            className="grid gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm sm:grid-cols-4"
          >
            <div className="relative sm:col-span-2">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={queryInput}
                onChange={(e) => setQueryInput(e.target.value)}
                placeholder={`Filter places in ${destination.name}...`}
                className="recovery-input pl-10 text-xs"
              />
            </div>
            <select
              aria-label="Place category"
              value={category}
              onChange={(e) => {
                setCategory(e.target.value as PlaceCategory | '')
                setPage(1)
              }}
              className="recovery-input text-xs"
            >
              {CATEGORIES.map((c) => (
                <option key={c || 'ALL'} value={c}>
                  {c || 'All Categories'}
                </option>
              ))}
            </select>
            <div className="flex gap-2">
              <select
                aria-label="Sort order"
                value={sort}
                onChange={(e) => setSort(e.target.value as 'name' | 'cost_asc' | 'cost_desc')}
                className="recovery-input text-xs"
              >
                <option value="name">Name (A–Z)</option>
                <option value="cost_asc">Cost: Low to High</option>
                <option value="cost_desc">Cost: High to Low</option>
              </select>
              <button
                type="submit"
                className="inline-flex h-10 shrink-0 items-center rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground"
              >
                Apply
              </button>
            </div>
          </form>

          {placesLoading ? (
            <LoadingCard message="Loading curated places..." />
          ) : places.length === 0 ? (
            <div className="rounded-2xl border border-border bg-card p-8 text-center text-xs text-muted-foreground">
              No places matched your filter criteria in {destination.name}.
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {places.map((pl) => {
                const extHref = safeExternalUrl(pl.sourceUrl)
                return (
                  <article key={pl.id} className="flex flex-col justify-between rounded-2xl border border-border bg-card p-5 shadow-sm">
                    <div>
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                          {pl.category}
                        </span>
                        <span className="text-xs font-bold text-foreground">
                          {pl.estimatedCostMinor > 0 ? formatMinorInr(pl.estimatedCostMinor) : 'Free / Entry varies'}
                        </span>
                      </div>
                      <h2 className="font-display text-base font-bold text-foreground">{pl.name}</h2>
                      {pl.addressLabel && <p className="mt-1 text-[11px] text-muted-foreground">{pl.addressLabel}</p>}
                      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{pl.description}</p>
                    </div>

                    <div className="mt-4 space-y-2 border-t border-border pt-3">
                      <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                        <span>{pl.sourceName || 'Curated Catalog'}</span>
                        {extHref && (
                          <a
                            href={extHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-primary hover:underline"
                          >
                            Source <ExternalLink className="size-3" />
                          </a>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => void openAddToTrip(pl)}
                        className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-full border border-primary/30 bg-primary/5 text-xs font-semibold text-primary hover:bg-primary/10"
                      >
                        <PlusCircle className="size-3.5" />
                        Add to Trip Itinerary
                      </button>
                    </div>
                  </article>
                )
              })}
            </div>
          )}

          {pagination && pagination.totalPages > 1 && (
            <div className="flex items-center justify-center gap-3 text-xs">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-full border border-border bg-card px-4 py-1.5 font-semibold disabled:opacity-40"
              >
                Previous
              </button>
              <span className="text-muted-foreground">
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <button
                type="button"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-full border border-border bg-card px-4 py-1.5 font-semibold disabled:opacity-40"
              >
                Next
              </button>
            </div>
          )}
        </div>
      )}

      {selectedPlace && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-to-trip-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-2xl">
            <h3 id="add-to-trip-title" className="font-display text-lg font-bold text-foreground">
              Add &ldquo;{selectedPlace.name}&rdquo; to Itinerary
            </h3>
            {!user ? (
              <div className="mt-4 space-y-3 text-xs text-muted-foreground">
                <p>Sign in first to save places directly into your personal trip days.</p>
                <div className="flex gap-2">
                  <Link
                    href="/login"
                    className="inline-flex h-9 items-center rounded-full bg-primary px-4 font-semibold text-primary-foreground"
                  >
                    Sign In
                  </Link>
                  <button
                    type="button"
                    onClick={() => setSelectedPlace(null)}
                    className="inline-flex h-9 items-center rounded-full border border-border px-4 font-semibold"
                  >
                    Close
                  </button>
                </div>
              </div>
            ) : trips.length === 0 ? (
              <div className="mt-4 space-y-3 text-xs text-muted-foreground">
                <p>You don&apos;t have a saved trip yet. Create one first to start building daily itineraries.</p>
                <div className="flex gap-2">
                  <Link
                    href={`/trips?destination=${encodeURIComponent(slug)}`}
                    className="inline-flex h-9 items-center gap-1 rounded-full bg-primary px-4 font-semibold text-primary-foreground"
                  >
                    <CalendarPlus className="size-3.5" />
                    Create Trip
                  </Link>
                  <button
                    type="button"
                    onClick={() => setSelectedPlace(null)}
                    className="inline-flex h-9 items-center rounded-full border border-border px-4 font-semibold"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleAddPlaceToDay} className="mt-4 space-y-3">
                <FeedbackBanner error={tripActionError} status={null} />
                <label className="block text-xs">
                  <span className="mb-1 block font-semibold">Select Trip</span>
                  <select
                    value={selectedTripId}
                    onChange={(e) => void handleTripSelectChange(e.target.value)}
                    className="recovery-input text-xs"
                  >
                    {trips.map((tr) => (
                      <option key={tr.id} value={tr.id}>
                        {tr.title} ({tr.startDate} → {tr.endDate})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-xs">
                  <span className="mb-1 block font-semibold">Select Day</span>
                  <select
                    value={selectedDayId}
                    onChange={(e) => setSelectedDayId(e.target.value)}
                    className="recovery-input text-xs"
                  >
                    {(selectedTripDetail?.days || []).map((day) => (
                      <option key={day.id} value={day.id}>
                        {day.title} ({day.dayDate})
                      </option>
                    ))}
                  </select>
                </label>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setSelectedPlace(null)}
                    className="inline-flex h-9 items-center rounded-full border border-border px-4 text-xs font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={addingToTrip || !selectedDayId}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-5 text-xs font-semibold text-primary-foreground disabled:opacity-60"
                  >
                    {addingToTrip && <Loader2 className="size-3.5 animate-spin" />}
                    Add Stop
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </GhoomiAppShell>
  )
}
