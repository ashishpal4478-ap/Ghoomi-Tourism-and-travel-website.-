'use client'

import { Loader2, Plus, Trash2, Users } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { FeedbackBanner } from '@/components/common/FeedbackBanner'
import { useToast } from '@/components/common/ToastProvider'
import { ghoomiApi, type SavedTravellerRecord } from '@/services/ghoomi-api'

const AGE_CATEGORIES: SavedTravellerRecord['ageCategory'][] = ['ADULT', 'CHILD', 'INFANT', 'SENIOR']

export function SavedTravellersSection() {
  const { showToast } = useToast()
  const [travellers, setTravellers] = useState<SavedTravellerRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [fullName, setFullName] = useState('')
  const [ageCategory, setAgeCategory] = useState<SavedTravellerRecord['ageCategory']>('ADULT')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [status, setStatus] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    ghoomiApi
      .getSavedTravellers()
      .then((res) => {
        if (active) setTravellers(res.travellers || [])
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load saved travellers.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault()
    if (saving || fullName.trim().length < 2) {
      setError('Full name must be at least 2 characters.')
      return
    }
    setSaving(true)
    setError(null)
    setStatus(null)
    try {
      const res = await ghoomiApi.createSavedTraveller({
        fullName: fullName.trim(),
        ageCategory,
        notes: notes.trim(),
      })
      setTravellers((prev) => [res.traveller, ...prev])
      setFullName('')
      setNotes('')
      setAgeCategory('ADULT')
      setStatus('Traveller saved to your profile.')
      showToast({ type: 'success', title: 'Traveller saved', message: `${res.traveller.fullName} added.` })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save traveller.')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: string) => {
    try {
      await ghoomiApi.deleteSavedTraveller(id)
      setTravellers((prev) => prev.filter((t) => t.id !== id))
      showToast({ type: 'info', title: 'Removed', message: 'Saved traveller removed.' })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete traveller.')
    }
  }

  return (
    <section className="rounded-2xl border border-border bg-card p-6 shadow-sm">
      <div className="mb-4 flex items-center gap-2.5 border-b border-border pb-4">
        <span className="flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary">
          <Users aria-hidden="true" className="size-5" />
        </span>
        <div>
          <h2 className="font-display text-lg font-bold text-foreground">Saved Travellers</h2>
          <p className="text-xs text-muted-foreground">Store frequent co-travellers for faster trip and booking entry.</p>
        </div>
      </div>

      <FeedbackBanner error={error} status={status} />

      <form onSubmit={handleAdd} className="mb-5 grid gap-3 sm:grid-cols-4">
        <input
          type="text"
          required
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          placeholder="Traveller full name"
          className="recovery-input text-xs sm:col-span-2"
        />
        <select
          value={ageCategory}
          onChange={(e) => setAgeCategory(e.target.value as SavedTravellerRecord['ageCategory'])}
          className="recovery-input text-xs"
        >
          {AGE_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
        >
          {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Plus className="size-3.5" />}
          Add Traveller
        </button>
        <input
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Optional dietary, seating, or accessibility notes"
          className="recovery-input text-xs sm:col-span-4"
        />
      </form>

      {loading ? (
        <p className="text-xs text-muted-foreground">Loading saved travellers...</p>
      ) : travellers.length === 0 ? (
        <p className="text-xs text-muted-foreground">No saved co-travellers yet.</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {travellers.map((t) => (
            <li
              key={t.id}
              className="flex items-start justify-between gap-3 rounded-xl border border-border bg-muted/30 p-3 text-xs"
            >
              <div>
                <p className="font-semibold text-foreground">
                  {t.fullName}{' '}
                  <span className="ml-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">
                    {t.ageCategory}
                  </span>
                </p>
                {t.notes && <p className="mt-1 text-muted-foreground">{t.notes}</p>}
              </div>
              <button
                type="button"
                onClick={() => handleDelete(t.id)}
                aria-label={`Remove ${t.fullName}`}
                className="rounded-lg p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
              >
                <Trash2 className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
