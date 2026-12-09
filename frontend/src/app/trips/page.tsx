'use client'

import { CalendarDays, Loader2, Plus, Route, Sparkles, Trash2 } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState, type FormEvent } from 'react'
import { AuthRequiredCard, FeedbackBanner, LoadingCard } from '@/components/common/FeedbackBanner'
import { useToast } from '@/components/common/ToastProvider'
import { GhoomiAppShell } from '@/components/layout/AppShell'
import { useSessionUser } from '@/hooks/useSessionUser'
import { formatMinorInr } from '@/lib/formatters'
import {
  ghoomiApi,
  type DestinationRecord,
  type PlanMode,
  type ProviderRecord,
  type TripRecord,
  type TripStatus,
} from '@/services/ghoomi-api'

const STATUS_FILTERS: Array<TripStatus | ''> = ['', 'DRAFT', 'PLANNED', 'ACTIVE', 'COMPLETED', 'CANCELLED']
const PLAN_MODES: PlanMode[] = ['BUDGET', 'BALANCED', 'COMFORT', 'CUSTOM']

export default function TripsPage() {
  const router = useRouter()
  const { showToast } = useToast()
  const { user, loading: authLoading } = useSessionUser('/trips')

  const [trips, setTrips] = useState<TripRecord[]>([])
  const [destinations, setDestinations] = useState<DestinationRecord[]>([])
  const [providers, setProviders] = useState<ProviderRecord[]>([])
  const [statusFilter, setStatusFilter] = useState<TripStatus | ''>('')
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [createMode, setCreateMode] = useState<'custom' | 'starter'>('custom')
  const [error, setError] = useState<string | null>(null)
  const [statusMsg, setStatusMsg] = useState<string | null>(null)

  // Form fields
  const [title, setTitle] = useState('')
  const [originLabel, setOriginLabel] = useState('New Delhi')
  const [destinationSlug, setDestinationSlug] = useState('')
  const [destinationLabel, setDestinationLabel] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [travelerCount, setTravelerCount] = useState('2')
  const [planMode, setPlanMode] = useState<PlanMode>('BALANCED')
  const [targetBudgetInr, setTargetBudgetInr] = useState('25000')
  const [ownVehicle, setOwnVehicle] = useState(false)
  const [alreadyHaveStay, setAlreadyHaveStay] = useState(false)

  useEffect(() => {
    if (typeof window === 'undefined') return
    const params = new URLSearchParams(window.location.search)
    const slugParam = params.get('destination')
    const labelParam = params.get('destinationLabel')
    const startParam = params.get('start')
    const endParam = params.get('end')
    const travParam = params.get('travellers')
    if (slugParam) setDestinationSlug(slugParam)
    if (labelParam) {
      setDestinationLabel(labelParam)
      setTitle(`${labelParam} Getaway`)
    }
    if (startParam) setStartDate(startParam)
    if (endParam) setEndDate(endParam)
    if (travParam) setTravelerCount(travParam)
  }, [])

  useEffect(() => {
    let active = true
    Promise.all([
      ghoomiApi.getDestinations({ limit: 50 }).catch(() => ({ success: true as const, destinations: [] })),
      ghoomiApi.getProviders().catch(() => ({ success: true as const, providers: [] })),
    ]).then(([destRes, provRes]) => {
      if (!active) return
      setDestinations(destRes.destinations || [])
      setProviders(provRes.providers || [])
    })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (authLoading) return
    if (!user) {
      setLoading(false)
      return
    }
    let active = true
    setLoading(true)
    ghoomiApi
      .getTrips(statusFilter)
      .then((res) => {
        if (active) setTrips(res.trips || [])
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load your trips.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [authLoading, user, statusFilter])

  useEffect(() => {
    if (!destinationSlug || destinations.length === 0) return
    const matched = destinations.find((d) => d.slug === destinationSlug)
    if (matched) {
      setDestinationLabel((prev) => prev || matched.name)
      setTitle((prev) => prev || `${matched.name} Itinerary`)
    }
  }, [destinationSlug, destinations])

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault()
    if (creating) return
    setError(null)
    setStatusMsg(null)

    if (!startDate || !endDate || !originLabel.trim()) {
      setError('Origin, start date, and end date are required.')
      return
    }
    const parsedBudget = Number(targetBudgetInr)
    const targetBudgetMinor =
      Number.isFinite(parsedBudget) && parsedBudget >= 0 ? Math.round(parsedBudget * 100) : 0
    const parsedTravellers = Math.max(1, Math.min(30, Number(travelerCount) || 1))

    setCreating(true)
    try {
      if (createMode === 'starter') {
        const res = await ghoomiApi.createManualStarterTrip({
          title: title.trim() || undefined,
          originLabel: originLabel.trim(),
          destinationSlug: destinationSlug || undefined,
          destinationLabel: destinationLabel.trim() || undefined,
          startDate,
          endDate,
          travelerCount: parsedTravellers,
          planMode,
          targetBudgetMinor,
          ownVehicle,
          alreadyHaveStay,
        })
        showToast({
          type: 'success',
          title: 'Starter Trip Created',
          message: `Scaffolded days${res.seededItemCount ? ` with ${res.seededItemCount} starter stops` : ''}.`,
        })
        router.push(`/trips/${res.trip.id}`)
        return
      }

      const matchedDest = destinations.find((d) => d.slug === destinationSlug)
      const destText = destinationLabel.trim() || matchedDest?.name || ''
      if (!destText) {
        setError('Please enter a destination name or choose a destination from the catalog.')
        setCreating(false)
        return
      }

      const res = await ghoomiApi.createTrip({
        title: title.trim() || `${destText} Trip`,
        originLabel: originLabel.trim(),
        destinationLabel: destText,
        destinationId: matchedDest?.id || null,
        startDate,
        endDate,
        travelerCount: parsedTravellers,
        planMode,
        targetBudgetMinor,
        ownVehicle,
        alreadyHaveStay,
      })
      showToast({ type: 'success', title: 'Trip created', message: 'Opening day-by-day workspace.' })
      router.push(`/trips/${res.trip.id}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create trip.')
    } finally {
      setCreating(false)
    }
  }

  const handleDeleteTrip = async (tripId: string) => {
    try {
      await ghoomiApi.deleteTrip(tripId)
      setTrips((prev) => prev.filter((t) => t.id !== tripId))
      setStatusMsg('Trip and its itinerary & budget records removed.')
      showToast({ type: 'info', title: 'Trip deleted', message: 'Trip removed.' })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete trip.')
    }
  }

  return (
    <GhoomiAppShell
      title="Trip Planner & Provider Hub"
      subtitle="Build day-by-day itineraries (up to 60 days), track integer-paise budgets, or launch a manual starter itinerary from the catalog."
    >
      {authLoading ? (
        <LoadingCard message="Checking your session..." />
      ) : !user ? (
        <AuthRequiredCard
          title="Sign in to plan trips"
          message="Create custom itineraries, manage trip budgets, and store multi-day travel schedules."
        />
      ) : (
        <div className="space-y-8">
          <div className="grid gap-6 lg:grid-cols-5">
            <section className="rounded-2xl border border-border bg-card p-6 shadow-sm lg:col-span-2">
              <div className="mb-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setCreateMode('custom')}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                    createMode === 'custom'
                      ? 'bg-primary text-primary-foreground'
                      : 'border border-border text-muted-foreground'
                  }`}
                >
                  <Plus className="size-3.5" /> Custom Trip
                </button>
                <button
                  type="button"
                  onClick={() => setCreateMode('starter')}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                    createMode === 'starter'
                      ? 'bg-primary text-primary-foreground'
                      : 'border border-border text-muted-foreground'
                  }`}
                >
                  <Sparkles className="size-3.5" /> Catalog Manual Starter
                </button>
              </div>

              <FeedbackBanner error={error} status={statusMsg} />

              <form onSubmit={handleCreate} className="space-y-3 text-xs">
                <label className="block">
                  <span className="mb-1 block font-semibold">Trip Title</span>
                  <input
                    type="text"
                    required={createMode === 'custom'}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Rajasthan Winter Trail"
                    className="recovery-input text-xs"
                  />
                </label>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block">
                    <span className="mb-1 block font-semibold">Origin City</span>
                    <input
                      type="text"
                      required
                      value={originLabel}
                      onChange={(e) => setOriginLabel(e.target.value)}
                      className="recovery-input text-xs"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block font-semibold">Catalog Destination</span>
                    <select
                      value={destinationSlug}
                      onChange={(e) => {
                        setDestinationSlug(e.target.value)
                        const found = destinations.find((d) => d.slug === e.target.value)
                        if (found) setDestinationLabel(found.name)
                      }}
                      className="recovery-input text-xs"
                    >
                      <option value="">— Custom Destination —</option>
                      {destinations.map((d) => (
                        <option key={d.id} value={d.slug}>
                          {d.name} ({d.stateRegion})
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <label className="block">
                  <span className="mb-1 block font-semibold">Destination Label</span>
                  <input
                    type="text"
                    required={createMode === 'custom' && !destinationSlug}
                    value={destinationLabel}
                    onChange={(e) => setDestinationLabel(e.target.value)}
                    placeholder="e.g. Jaipur, Goa, Manali"
                    className="recovery-input text-xs"
                  />
                </label>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block">
                    <span className="mb-1 block font-semibold">Start Date</span>
                    <input
                      type="date"
                      required
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="recovery-input text-xs"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block font-semibold">End Date</span>
                    <input
                      type="date"
                      required
                      min={startDate || undefined}
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="recovery-input text-xs"
                    />
                  </label>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <label className="block">
                    <span className="mb-1 block font-semibold">Travellers</span>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={travelerCount}
                      onChange={(e) => setTravelerCount(e.target.value)}
                      className="recovery-input text-xs"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block font-semibold">Plan Mode</span>
                    <select
                      value={planMode}
                      onChange={(e) => setPlanMode(e.target.value as PlanMode)}
                      className="recovery-input text-xs"
                    >
                      {PLAN_MODES.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="mb-1 block font-semibold">Target (INR)</span>
                    <input
                      type="number"
                      min={0}
                      value={targetBudgetInr}
                      onChange={(e) => setTargetBudgetInr(e.target.value)}
                      className="recovery-input text-xs"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap gap-4 pt-1">
                  <label className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={ownVehicle}
                      onChange={(e) => setOwnVehicle(e.target.checked)}
                    />
                    Using own vehicle
                  </label>
                  <label className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={alreadyHaveStay}
                      onChange={(e) => setAlreadyHaveStay(e.target.checked)}
                    />
                    Already have stay
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={creating}
                  className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-full bg-primary text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
                >
                  {creating && <Loader2 className="size-3.5 animate-spin" />}
                  {createMode === 'starter' ? 'Generate Manual Starter Trip' : 'Create Trip & Build Days'}
                </button>
              </form>
            </section>

            <section className="space-y-4 rounded-2xl border border-border bg-card p-6 shadow-sm lg:col-span-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-lg font-bold text-foreground">Saved Trips</h2>
                <select
                  aria-label="Filter trips by status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as TripStatus | '')}
                  className="rounded-full border border-border bg-background px-3 py-1.5 text-xs font-medium"
                >
                  {STATUS_FILTERS.map((st) => (
                    <option key={st || 'ALL'} value={st}>
                      {st || 'All Statuses'}
                    </option>
                  ))}
                </select>
              </div>

              {loading ? (
                <LoadingCard message="Loading your trips..." />
              ) : trips.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
                  No trips saved yet. Create your first trip using the form or pick a destination from the catalog.
                </div>
              ) : (
                <div className="space-y-3">
                  {trips.map((tr) => (
                    <article
                      key={tr.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-muted/30 p-4 text-xs"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-[10px] font-bold text-primary">
                            {tr.status}
                          </span>
                          <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold">
                            {tr.planMode}
                          </span>
                          <strong className="text-sm text-foreground">{tr.title}</strong>
                        </div>
                        <p className="text-muted-foreground">
                          <Route className="mr-1 inline size-3.5" />
                          {tr.originLabel} → {tr.destinationLabel} ·{' '}
                          <CalendarDays className="mx-1 inline size-3.5" />
                          {tr.startDate} to {tr.endDate} · {tr.travelerCount} traveller(s)
                        </p>
                        <p className="text-[11px] font-semibold text-foreground">
                          Target Budget: {formatMinorInr(tr.targetBudgetMinor)}
                          {tr.ownVehicle ? ' · Own Vehicle' : ''}
                          {tr.alreadyHaveStay ? ' · Stay Arranged' : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/trips/${encodeURIComponent(tr.id)}`}
                          className="inline-flex h-8 items-center rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
                        >
                          Open Workspace
                        </Link>
                        <button
                          type="button"
                          onClick={() => void handleDeleteTrip(tr.id)}
                          aria-label={`Delete ${tr.title}`}
                          className="inline-flex h-8 items-center rounded-full border border-border px-2.5 text-destructive hover:bg-destructive/10"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Honest Provider Capabilities Registry */}
          <section className="rounded-2xl border border-border bg-card p-6 shadow-sm">
            <h2 className="font-display text-base font-bold text-foreground">Provider Integration Registry</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Live supplier quotes and instant ticketing remain disabled until partner APIs are onboarded; all listed verticals currently operate in{' '}
              <strong>PLANNING_ONLY</strong> mode.
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {providers.map((p) => (
                <div key={p.code} className="rounded-xl border border-border bg-muted/30 p-3.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <strong className="text-foreground">{p.name}</strong>
                    <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                      {p.capabilityMode}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-muted-foreground">{p.vertical}</p>
                  {p.notes && <p className="mt-1 text-[11px] text-muted-foreground">{p.notes}</p>}
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </GhoomiAppShell>
  )
}
