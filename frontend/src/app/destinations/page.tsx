'use client'

import { Compass, Loader2, MapPin, Route, Search, Utensils } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useState, type FormEvent } from 'react'
import { FeedbackBanner, LoadingCard } from '@/components/common/FeedbackBanner'
import { GhoomiAppShell } from '@/components/layout/AppShell'
import { formatMinorInr } from '@/lib/formatters'
import {
  ghoomiApi,
  type DestinationRecord,
  type PaginationMeta,
  type PlaceCategory,
  type PlaceRecord,
} from '@/services/ghoomi-api'

const PLACE_CATEGORIES: Array<PlaceCategory | ''> = ['', 'ATTRACTION', 'RESTAURANT', 'ACTIVITY', 'OTHER']

export default function DestinationsPage() {
  const [tab, setTab] = useState<'destinations' | 'places'>('destinations')

  // Destinations state
  const [destinations, setDestinations] = useState<DestinationRecord[]>([])
  const [destPagination, setDestPagination] = useState<PaginationMeta | null>(null)
  const [destQueryInput, setDestQueryInput] = useState('')
  const [destQuery, setDestQuery] = useState('')
  const [destStateRegion, setDestStateRegion] = useState('')
  const [destSort, setDestSort] = useState<'name' | 'recent'>('name')
  const [destPage, setDestPage] = useState(1)
  const [destLoading, setDestLoading] = useState(true)
  const [destError, setDestError] = useState<string | null>(null)

  // Places state
  const [places, setPlaces] = useState<PlaceRecord[]>([])
  const [placePagination, setPlacePagination] = useState<PaginationMeta | null>(null)
  const [placeQueryInput, setPlaceQueryInput] = useState('')
  const [placeQuery, setPlaceQuery] = useState('')
  const [placeCategory, setPlaceCategory] = useState<PlaceCategory | ''>('')
  const [placeSort, setPlaceSort] = useState<'name' | 'cost_asc' | 'cost_desc'>('name')
  const [placePage, setPlacePage] = useState(1)
  const [placeLoading, setPlaceLoading] = useState(false)
  const [placeError, setPlaceError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    setDestLoading(true)
    setDestError(null)
    ghoomiApi
      .getDestinations({
        query: destQuery || undefined,
        stateRegion: destStateRegion || undefined,
        sort: destSort,
        page: destPage,
        limit: 12,
      })
      .then((res) => {
        if (!active) return
        setDestinations(res.destinations || [])
        setDestPagination(res.pagination || null)
      })
      .catch((err) => {
        if (active) setDestError(err instanceof Error ? err.message : 'Unable to load destinations.')
      })
      .finally(() => {
        if (active) setDestLoading(false)
      })
    return () => {
      active = false
    }
  }, [destQuery, destStateRegion, destSort, destPage])

  useEffect(() => {
    if (tab !== 'places') return
    let active = true
    setPlaceLoading(true)
    setPlaceError(null)
    ghoomiApi
      .getPlaces({
        query: placeQuery || undefined,
        category: placeCategory || undefined,
        sort: placeSort,
        page: placePage,
        limit: 12,
      })
      .then((res) => {
        if (!active) return
        setPlaces(res.places || [])
        setPlacePagination(res.pagination || null)
      })
      .catch((err) => {
        if (active) setPlaceError(err instanceof Error ? err.message : 'Unable to load places.')
      })
      .finally(() => {
        if (active) setPlaceLoading(false)
      })
    return () => {
      active = false
    }
  }, [tab, placeQuery, placeCategory, placeSort, placePage])

  const submitDestSearch = (e: FormEvent) => {
    e.preventDefault()
    setDestPage(1)
    setDestQuery(destQueryInput.trim())
  }

  const submitPlaceSearch = (e: FormEvent) => {
    e.preventDefault()
    setPlacePage(1)
    setPlaceQuery(placeQueryInput.trim())
  }

  return (
    <GhoomiAppShell
      title="Explore Destinations & Places"
      subtitle="Browse verified destination guides, attractions, restaurants, and activities across India. Use any destination to start planning a trip."
    >
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setTab('destinations')}
          className={`inline-flex items-center gap-2 rounded-full px-5 py-2 text-xs font-semibold transition-colors sm:text-sm ${
            tab === 'destinations'
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'border border-border bg-card text-muted-foreground hover:text-foreground'
          }`}
        >
          <Compass className="size-4" />
          Destinations
        </button>
        <button
          type="button"
          onClick={() => setTab('places')}
          className={`inline-flex items-center gap-2 rounded-full px-5 py-2 text-xs font-semibold transition-colors sm:text-sm ${
            tab === 'places'
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'border border-border bg-card text-muted-foreground hover:text-foreground'
          }`}
        >
          <Utensils className="size-4" />
          All Places &amp; Food
        </button>
      </div>

      {tab === 'destinations' ? (
        <div className="space-y-6">
          <form
            onSubmit={submitDestSearch}
            className="grid gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm sm:grid-cols-4"
          >
            <div className="relative sm:col-span-2">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={destQueryInput}
                onChange={(e) => setDestQueryInput(e.target.value)}
                placeholder="Search city or region (e.g. Jaipur, Manali, Goa)"
                className="recovery-input pl-10 text-xs"
              />
            </div>
            <input
              type="text"
              value={destStateRegion}
              onChange={(e) => {
                setDestStateRegion(e.target.value)
                setDestPage(1)
              }}
              placeholder="Filter state / region"
              className="recovery-input text-xs"
            />
            <div className="flex gap-2">
              <select
                aria-label="Sort destinations"
                value={destSort}
                onChange={(e) => setDestSort(e.target.value as 'name' | 'recent')}
                className="recovery-input text-xs"
              >
                <option value="name">A – Z</option>
                <option value="recent">Recently Updated</option>
              </select>
              <button
                type="submit"
                className="inline-flex h-10 shrink-0 items-center rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
              >
                Search
              </button>
            </div>
          </form>

          <FeedbackBanner error={destError} status={null} />

          {destLoading ? (
            <LoadingCard message="Loading destinations catalog..." />
          ) : destinations.length === 0 ? (
            <div className="rounded-2xl border border-border bg-card p-8 text-center">
              <p className="font-display text-base font-bold text-foreground">No destinations matched</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Try clearing your filters or ask an administrator to run the destination seed script.
              </p>
              {(destQuery || destStateRegion) && (
                <button
                  type="button"
                  onClick={() => {
                    setDestQueryInput('')
                    setDestQuery('')
                    setDestStateRegion('')
                    setDestPage(1)
                  }}
                  className="mt-4 inline-flex h-9 items-center rounded-full border border-border px-4 text-xs font-semibold hover:bg-muted"
                >
                  Clear filters
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                {destinations.map((dest) => (
                  <article
                    key={dest.id}
                    className="flex flex-col justify-between rounded-2xl border border-border bg-card p-5 shadow-sm transition hover:border-primary/40"
                  >
                    <div>
                      <div className="mb-2 flex items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 font-semibold text-primary">
                          <MapPin className="size-3" />
                          {dest.stateRegion || dest.countryCode}
                        </span>
                        <span className="text-[11px] text-muted-foreground">{dest.contentSource || 'Editorial'}</span>
                      </div>
                      <h2 className="font-display text-lg font-bold text-foreground">{dest.name}</h2>
                      <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-muted-foreground">
                        {dest.summary || 'Explore verified attractions, food, and activities.'}
                      </p>
                    </div>
                    <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-border pt-3">
                      <Link
                        href={`/destinations/${encodeURIComponent(dest.slug)}`}
                        className="inline-flex h-9 flex-1 items-center justify-center rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
                      >
                        View Places
                      </Link>
                      <Link
                        href={`/trips?destination=${encodeURIComponent(dest.slug)}`}
                        className="inline-flex h-9 items-center gap-1 rounded-full border border-border px-3.5 text-xs font-semibold text-foreground hover:bg-muted"
                      >
                        <Route className="size-3.5" />
                        Plan Trip
                      </Link>
                    </div>
                  </article>
                ))}
              </div>

              {destPagination && destPagination.totalPages > 1 && (
                <div className="flex items-center justify-center gap-3 text-xs">
                  <button
                    type="button"
                    disabled={destPage <= 1}
                    onClick={() => setDestPage((p) => Math.max(1, p - 1))}
                    className="rounded-full border border-border bg-card px-4 py-1.5 font-semibold disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <span className="text-muted-foreground">
                    Page {destPagination.page} of {destPagination.totalPages} ({destPagination.total} total)
                  </span>
                  <button
                    type="button"
                    disabled={destPage >= destPagination.totalPages}
                    onClick={() => setDestPage((p) => p + 1)}
                    className="rounded-full border border-border bg-card px-4 py-1.5 font-semibold disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          <form
            onSubmit={submitPlaceSearch}
            className="grid gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm sm:grid-cols-4"
          >
            <div className="relative sm:col-span-2">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={placeQueryInput}
                onChange={(e) => setPlaceQueryInput(e.target.value)}
                placeholder="Search attractions, cafes, or activities"
                className="recovery-input pl-10 text-xs"
              />
            </div>
            <select
              aria-label="Filter place category"
              value={placeCategory}
              onChange={(e) => {
                setPlaceCategory(e.target.value as PlaceCategory | '')
                setPlacePage(1)
              }}
              className="recovery-input text-xs"
            >
              {PLACE_CATEGORIES.map((cat) => (
                <option key={cat || 'ALL'} value={cat}>
                  {cat || 'All Categories'}
                </option>
              ))}
            </select>
            <div className="flex gap-2">
              <select
                aria-label="Sort places"
                value={placeSort}
                onChange={(e) => setPlaceSort(e.target.value as 'name' | 'cost_asc' | 'cost_desc')}
                className="recovery-input text-xs"
              >
                <option value="name">Name (A–Z)</option>
                <option value="cost_asc">Cost: Low to High</option>
                <option value="cost_desc">Cost: High to Low</option>
              </select>
              <button
                type="submit"
                className="inline-flex h-10 shrink-0 items-center rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
              >
                {placeLoading ? <Loader2 className="size-3.5 animate-spin" /> : 'Filter'}
              </button>
            </div>
          </form>

          <FeedbackBanner error={placeError} status={null} />

          {placeLoading ? (
            <LoadingCard message="Loading places..." />
          ) : places.length === 0 ? (
            <div className="rounded-2xl border border-border bg-card p-8 text-center text-xs text-muted-foreground">
              No matching places found for your current filters.
            </div>
          ) : (
            <>
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {places.map((pl) => (
                  <article key={pl.id} className="flex flex-col justify-between rounded-2xl border border-border bg-card p-5 shadow-sm">
                    <div>
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                          {pl.category}
                        </span>
                        <span className="text-xs font-bold text-foreground">
                          {pl.estimatedCostMinor > 0 ? formatMinorInr(pl.estimatedCostMinor) : 'Free / Indicative'}
                        </span>
                      </div>
                      <h3 className="font-display text-base font-bold text-foreground">{pl.name}</h3>
                      {pl.addressLabel && <p className="mt-1 text-[11px] text-muted-foreground">{pl.addressLabel}</p>}
                      <p className="mt-2 line-clamp-3 text-xs text-muted-foreground">{pl.description}</p>
                    </div>
                    <p className="mt-4 border-t border-border pt-2.5 text-[11px] text-muted-foreground">
                      Source: {pl.sourceName || 'Curated Catalog'}
                    </p>
                  </article>
                ))}
              </div>

              {placePagination && placePagination.totalPages > 1 && (
                <div className="flex items-center justify-center gap-3 text-xs">
                  <button
                    type="button"
                    disabled={placePage <= 1}
                    onClick={() => setPlacePage((p) => Math.max(1, p - 1))}
                    className="rounded-full border border-border bg-card px-4 py-1.5 font-semibold disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <span className="text-muted-foreground">
                    Page {placePagination.page} of {placePagination.totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={placePage >= placePagination.totalPages}
                    onClick={() => setPlacePage((p) => p + 1)}
                    className="rounded-full border border-border bg-card px-4 py-1.5 font-semibold disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </GhoomiAppShell>
  )
}
