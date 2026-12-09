'use client'

import { ArrowLeft, Calendar, Loader2, RefreshCw, Save, Settings2, Wallet } from 'lucide-react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useEffect, useState, type FormEvent } from 'react'
import { AuthRequiredCard, FeedbackBanner, LoadingCard } from '@/components/common/FeedbackBanner'
import { useToast } from '@/components/common/ToastProvider'
import { GhoomiAppShell } from '@/components/layout/AppShell'
import { TripBudgetTab } from '@/components/trips/TripBudgetTab'
import { TripItineraryTab } from '@/components/trips/TripItineraryTab'
import { useSessionUser } from '@/hooks/useSessionUser'
import {
  AuthApiError,
} from '@/services/auth-api'
import {
  ghoomiApi,
  type PlanMode,
  type TripRecord,
  type TripStatus,
} from '@/services/ghoomi-api'

const STATUSES: TripStatus[] = ['DRAFT', 'PLANNED', 'ACTIVE', 'COMPLETED', 'CANCELLED']
const PLAN_MODES: PlanMode[] = ['BUDGET', 'BALANCED', 'COMFORT', 'CUSTOM']

export default function TripWorkspacePage() {
  const params = useParams<{ id: string }>()
  const tripId = typeof params?.id === 'string' ? params.id : ''
  const { showToast } = useToast()
  const { user, loading: authLoading } = useSessionUser(`/trips/${tripId}`)

  const [tab, setTab] = useState<'itinerary' | 'budget' | 'settings'>('itinerary')
  const [trip, setTrip] = useState<TripRecord | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [conflictDetected, setConflictDetected] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [statusMsg, setStatusMsg] = useState<string | null>(null)
  const [budgetRefresh, setBudgetRefresh] = useState(0)

  // Editable settings state
  const [title, setTitle] = useState('')
  const [originLabel, setOriginLabel] = useState('')
  const [destinationLabel, setDestinationLabel] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [travelerCount, setTravelerCount] = useState('1')
  const [statusVal, setStatusVal] = useState<TripStatus>('DRAFT')
  const [planMode, setPlanMode] = useState<PlanMode>('BALANCED')
  const [targetBudgetInr, setTargetBudgetInr] = useState('0')
  const [ownVehicle, setOwnVehicle] = useState(false)
  const [alreadyHaveStay, setAlreadyHaveStay] = useState(false)
  const [prefNotes, setPrefNotes] = useState('')

  const hydrateTrip = (tr: TripRecord) => {
    setTrip(tr)
    setTitle(tr.title)
    setOriginLabel(tr.originLabel)
    setDestinationLabel(tr.destinationLabel)
    setStartDate(tr.startDate)
    setEndDate(tr.endDate)
    setTravelerCount(String(tr.travelerCount))
    setStatusVal(tr.status)
    setPlanMode(tr.planMode)
    setTargetBudgetInr(String(Math.round((tr.targetBudgetMinor || 0) / 100)))
    setOwnVehicle(Boolean(tr.ownVehicle))
    setAlreadyHaveStay(Boolean(tr.alreadyHaveStay))
    setPrefNotes(typeof tr.preferences === 'string' ? tr.preferences : JSON.stringify(tr.preferences || ''))
    setConflictDetected(false)
  }

  const loadTrip = async () => {
    if (!tripId) return
    setLoading(true)
    setError(null)
    try {
      const res = await ghoomiApi.getTripById(tripId)
      hydrateTrip(res.trip)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Trip not found.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!authLoading && user && tripId) {
      void loadTrip()
    } else if (!authLoading && !user) {
      setLoading(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, user, tripId])

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault()
    if (!trip || saving) return
    setSaving(true)
    setError(null)
    setStatusMsg(null)
    try {
      const parsedBudget = Number(targetBudgetInr)
      const targetBudgetMinor =
        Number.isFinite(parsedBudget) && parsedBudget >= 0 ? Math.round(parsedBudget * 100) : 0
      const res = await ghoomiApi.updateTrip(trip.id, {
        version: trip.version,
        title: title.trim(),
        originLabel: originLabel.trim(),
        destinationLabel: destinationLabel.trim(),
        startDate,
        endDate,
        travelerCount: Math.max(1, Math.min(30, Number(travelerCount) || 1)),
        status: statusVal,
        planMode,
        targetBudgetMinor,
        ownVehicle,
        alreadyHaveStay,
        preferences: prefNotes.trim(),
      })
      hydrateTrip(res.trip)
      setBudgetRefresh((n) => n + 1)
      const msg = res.message || 'Trip updated cleanly.'
      setStatusMsg(msg)
      showToast({ type: 'success', title: 'Trip updated', message: msg })
    } catch (err) {
      if (err instanceof AuthApiError && err.status === 409) {
        setConflictDetected(true)
      }
      setError(err instanceof Error ? err.message : 'Unable to save trip settings.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <GhoomiAppShell
      title={trip ? trip.title : 'Trip Workspace'}
      subtitle={
        trip
          ? `${trip.originLabel} → ${trip.destinationLabel} · ${trip.startDate} to ${trip.endDate} · Version v${trip.version}`
          : 'Manage your daily stops, deterministic budget, and trip preferences.'
      }
    >
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link href="/trips" className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline">
          <ArrowLeft className="size-3.5" /> Back to My Trips
        </Link>
        {trip && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setTab('itinerary')}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold ${
                tab === 'itinerary' ? 'bg-primary text-primary-foreground' : 'border border-border bg-card'
              }`}
            >
              <Calendar className="size-3.5" /> Itinerary ({trip.days?.length || 0} Days)
            </button>
            <button
              type="button"
              onClick={() => setTab('budget')}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold ${
                tab === 'budget' ? 'bg-primary text-primary-foreground' : 'border border-border bg-card'
              }`}
            >
              <Wallet className="size-3.5" /> Budget Engine
            </button>
            <button
              type="button"
              onClick={() => setTab('settings')}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold ${
                tab === 'settings' ? 'bg-primary text-primary-foreground' : 'border border-border bg-card'
              }`}
            >
              <Settings2 className="size-3.5" /> Settings &amp; Preferences
            </button>
          </div>
        )}
      </div>

      {authLoading ? (
        <LoadingCard message="Checking authentication..." />
      ) : !user ? (
        <AuthRequiredCard title="Sign in required" message="Sign in to view or edit your saved trips." />
      ) : loading ? (
        <LoadingCard message="Loading trip workspace..." />
      ) : !trip ? (
        <FeedbackBanner error={error || 'Trip not found.'} status={null} />
      ) : (
        <div className="space-y-6">
          <FeedbackBanner error={error} status={statusMsg} />
          {conflictDetected && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs">
              <span>This trip was updated in another session (optimistic lock conflict v{trip.version}).</span>
              <button
                type="button"
                onClick={() => void loadTrip()}
                className="inline-flex items-center gap-1 rounded-full bg-primary px-3.5 py-1.5 font-semibold text-primary-foreground"
              >
                <RefreshCw className="size-3.5" /> Reload Latest Trip
              </button>
            </div>
          )}

          {tab === 'itinerary' && (
            <TripItineraryTab trip={trip} onChanged={() => setBudgetRefresh((n) => n + 1)} />
          )}

          {tab === 'budget' && <TripBudgetTab tripId={trip.id} refreshSignal={budgetRefresh} />}

          {tab === 'settings' && (
            <form
              onSubmit={handleSaveSettings}
              className="mx-auto max-w-3xl space-y-4 rounded-2xl border border-border bg-card p-6 text-xs shadow-sm"
            >
              <h2 className="font-display text-lg font-bold text-foreground">
                Trip Settings &amp; Preferences (Version v{trip.version})
              </h2>
              <p className="text-muted-foreground">
                Changing trip start/end dates automatically rebuilds the daily itinerary scaffolding cleanly up to 60 days.
              </p>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block font-semibold">Trip Title</span>
                  <input type="text" required value={title} onChange={(e) => setTitle(e.target.value)} className="recovery-input text-xs" />
                </label>
                <label className="block">
                  <span className="mb-1 block font-semibold">Status</span>
                  <select value={statusVal} onChange={(e) => setStatusVal(e.target.value as TripStatus)} className="recovery-input text-xs">
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="mb-1 block font-semibold">Origin</span>
                  <input type="text" required value={originLabel} onChange={(e) => setOriginLabel(e.target.value)} className="recovery-input text-xs" />
                </label>
                <label className="block">
                  <span className="mb-1 block font-semibold">Destination</span>
                  <input type="text" required value={destinationLabel} onChange={(e) => setDestinationLabel(e.target.value)} className="recovery-input text-xs" />
                </label>
                <label className="block">
                  <span className="mb-1 block font-semibold">Start Date</span>
                  <input type="date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} className="recovery-input text-xs" />
                </label>
                <label className="block">
                  <span className="mb-1 block font-semibold">End Date</span>
                  <input type="date" required min={startDate || undefined} value={endDate} onChange={(e) => setEndDate(e.target.value)} className="recovery-input text-xs" />
                </label>
                <label className="block">
                  <span className="mb-1 block font-semibold">Travellers</span>
                  <input type="number" min={1} max={30} value={travelerCount} onChange={(e) => setTravelerCount(e.target.value)} className="recovery-input text-xs" />
                </label>
                <label className="block">
                  <span className="mb-1 block font-semibold">Plan Mode</span>
                  <select value={planMode} onChange={(e) => setPlanMode(e.target.value as PlanMode)} className="recovery-input text-xs">
                    {PLAN_MODES.map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </label>
                <label className="block sm:col-span-2">
                  <span className="mb-1 block font-semibold">Target Budget (INR)</span>
                  <input type="number" min={0} value={targetBudgetInr} onChange={(e) => setTargetBudgetInr(e.target.value)} className="recovery-input text-xs" />
                </label>
              </div>

              <div className="flex flex-wrap gap-6 pt-1">
                <label className="inline-flex items-center gap-2">
                  <input type="checkbox" checked={ownVehicle} onChange={(e) => setOwnVehicle(e.target.checked)} />
                  Travelling in own vehicle
                </label>
                <label className="inline-flex items-center gap-2">
                  <input type="checkbox" checked={alreadyHaveStay} onChange={(e) => setAlreadyHaveStay(e.target.checked)} />
                  Accommodation already arranged
                </label>
              </div>

              <label className="block">
                <span className="mb-1 block font-semibold">Preference Notes</span>
                <textarea
                  rows={3}
                  value={prefNotes}
                  onChange={(e) => setPrefNotes(e.target.value)}
                  placeholder="Dietary preferences, pace, wheelchair accessibility..."
                  className="recovery-input text-xs"
                />
              </label>

              <button
                type="submit"
                disabled={saving}
                className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-6 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
              >
                {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
                Save Trip Settings
              </button>
            </form>
          )}
        </div>
      )}
    </GhoomiAppShell>
  )
}
