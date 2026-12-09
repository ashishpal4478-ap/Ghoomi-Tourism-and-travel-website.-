'use client'

import { Loader2, Plus, Trash2, Wallet } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { FeedbackBanner } from '@/components/common/FeedbackBanner'
import { useToast } from '@/components/common/ToastProvider'
import { formatMinorInr } from '@/lib/formatters'
import {
  ghoomiApi,
  type BudgetBasis,
  type BudgetCategory,
  type TripBudgetSummary,
} from '@/services/ghoomi-api'

const BUDGET_CATEGORIES: BudgetCategory[] = [
  'TRANSPORT',
  'STAY',
  'FOOD',
  'ACTIVITIES',
  'LOCAL_TRANSIT',
  'MISC',
]
const BUDGET_BASES: BudgetBasis[] = ['PER_TRIP', 'PER_PERSON', 'PER_NIGHT', 'PER_DAY']

export function TripBudgetTab({ tripId, refreshSignal }: { tripId: string; refreshSignal: number }) {
  const { showToast } = useToast()
  const [summary, setSummary] = useState<TripBudgetSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [category, setCategory] = useState<BudgetCategory>('STAY')
  const [label, setLabel] = useState('')
  const [amountInr, setAmountInr] = useState('')
  const [quantity, setQuantity] = useState('1')
  const [basis, setBasis] = useState<BudgetBasis>('PER_TRIP')
  const [notes, setNotes] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    ghoomiApi
      .getTripBudget(tripId)
      .then((res) => {
        if (active) setSummary(res.budget)
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load trip budget.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [tripId, refreshSignal])

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault()
    if (saving || !label.trim()) return
    const parsedAmount = Number(amountInr)
    const parsedQty = Number(quantity)
    if (!Number.isFinite(parsedAmount) || parsedAmount < 0 || !Number.isInteger(parsedQty) || parsedQty < 1) {
      setError('Enter a valid non-negative INR amount and integer quantity >= 1.')
      return
    }
    setSaving(true)
    setError(null)
    try {
      const res = await ghoomiApi.createTripBudgetItem(tripId, {
        category,
        label: label.trim(),
        amountMinor: Math.round(parsedAmount * 100),
        quantity: parsedQty,
        basis,
        notes: notes.trim(),
      })
      setSummary(res.budget)
      setLabel('')
      setAmountInr('')
      setQuantity('1')
      setNotes('')
      showToast({ type: 'success', title: 'Budget item added', message: 'Deterministic totals updated.' })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add budget item.')
    } finally {
      setSaving(false)
    }
  }

  const handleIncrementQty = async (id: string, currentQty: number, delta: number) => {
    const nextQty = currentQty + delta
    if (nextQty < 1 || nextQty > 100) return
    try {
      const res = await ghoomiApi.updateTripBudgetItem(tripId, id, { quantity: nextQty })
      setSummary(res.budget)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update budget item.')
    }
  }

  const handleDelete = async (id: string) => {
    try {
      const res = await ghoomiApi.deleteTripBudgetItem(tripId, id)
      setSummary(res.budget)
      showToast({ type: 'info', title: 'Deleted', message: 'Budget item removed.' })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete budget item.')
    }
  }

  if (loading && !summary) {
    return <p className="text-xs text-muted-foreground">Calculating integer-paise trip budget...</p>
  }

  return (
    <div className="space-y-6">
      <FeedbackBanner error={error} status={null} />

      {summary && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
              <p className="text-[11px] font-semibold text-muted-foreground uppercase">Target Budget</p>
              <p className="mt-1 font-display text-2xl font-bold text-foreground">
                {formatMinorInr(summary.targetBudgetMinor)}
              </p>
            </div>
            <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
              <p className="text-[11px] font-semibold text-muted-foreground uppercase">Planned Total</p>
              <p className="mt-1 font-display text-2xl font-bold text-primary">
                {formatMinorInr(summary.combinedPlannedMinor)}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                Manual {formatMinorInr(summary.manualTotalMinor)} + Itinerary {formatMinorInr(summary.itineraryEstimatedMinor)}
              </p>
            </div>
            <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
              <p className="text-[11px] font-semibold text-muted-foreground uppercase">Remaining vs Target</p>
              <p
                className={`mt-1 font-display text-2xl font-bold ${
                  summary.isOverTarget ? 'text-destructive' : 'text-emerald-700'
                }`}
              >
                {formatMinorInr(summary.remainingBudgetMinor)}
              </p>
              {summary.isOverTarget && (
                <p className="mt-0.5 text-[11px] font-semibold text-destructive">Over target budget</p>
              )}
            </div>
            <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
              <p className="text-[11px] font-semibold text-muted-foreground uppercase">
                Per Traveller ({summary.travelerCount})
              </p>
              <p className="mt-1 font-display text-2xl font-bold text-foreground">
                {formatMinorInr(summary.perPersonFloorMinor)}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">Indicative estimate</p>
            </div>
          </div>

          <div className="grid gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm sm:grid-cols-3 lg:grid-cols-6">
            {BUDGET_CATEGORIES.map((cat) => (
              <div key={cat} className="rounded-xl bg-muted/40 p-3 text-xs">
                <p className="text-[10px] font-bold text-muted-foreground">{cat.replace(/_/g, ' ')}</p>
                <p className="mt-1 font-bold text-foreground">{formatMinorInr(summary.byCategory[cat] || 0)}</p>
              </div>
            ))}
          </div>
        </>
      )}

      <div className="grid gap-6 lg:grid-cols-5">
        <form onSubmit={handleAdd} className="space-y-3 rounded-2xl border border-border bg-card p-5 shadow-sm lg:col-span-2">
          <div className="flex items-center gap-2">
            <Wallet className="size-4 text-primary" />
            <h3 className="font-display text-base font-bold text-foreground">Add Budget Item</h3>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs">
              <span className="mb-1 block font-semibold">Category</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as BudgetCategory)}
                className="recovery-input text-xs"
              >
                {BUDGET_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c.replace(/_/g, ' ')}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs">
              <span className="mb-1 block font-semibold">Pricing Basis</span>
              <select
                value={basis}
                onChange={(e) => setBasis(e.target.value as BudgetBasis)}
                className="recovery-input text-xs"
              >
                {BUDGET_BASES.map((b) => (
                  <option key={b} value={b}>
                    {b.replace(/_/g, ' ')}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block text-xs">
            <span className="mb-1 block font-semibold">Line Item Label</span>
            <input
              type="text"
              required
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. Boutique Hotel (2 nights)"
              className="recovery-input text-xs"
            />
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs">
              <span className="mb-1 block font-semibold">Unit Cost (INR)</span>
              <input
                type="number"
                required
                min={0}
                step="1"
                value={amountInr}
                onChange={(e) => setAmountInr(e.target.value)}
                placeholder="2500"
                className="recovery-input text-xs"
              />
            </label>
            <label className="block text-xs">
              <span className="mb-1 block font-semibold">Quantity</span>
              <input
                type="number"
                required
                min={1}
                max={100}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="recovery-input text-xs"
              />
            </label>
          </div>

          <label className="block text-xs">
            <span className="mb-1 block font-semibold">Notes</span>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional notes"
              className="recovery-input text-xs"
            />
          </label>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-full bg-primary text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
          >
            {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Plus className="size-3.5" />}
            Add Expense
          </button>
        </form>

        <div className="space-y-3 rounded-2xl border border-border bg-card p-5 shadow-sm lg:col-span-3">
          <h3 className="font-display text-base font-bold text-foreground">Budget Breakdown Items</h3>
          {!summary || summary.items.length === 0 ? (
            <p className="text-xs text-muted-foreground">No manual budget items added yet.</p>
          ) : (
            <ul className="space-y-2.5">
              {summary.items.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-muted/30 p-3.5 text-xs"
                >
                  <div>
                    <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">
                      {item.category}
                    </span>
                    <strong className="ml-2 text-foreground">{item.label}</strong>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {formatMinorInr(item.amountMinor)} × {item.quantity} ({item.basis.replace(/_/g, ' ')}) ={' '}
                      <strong className="text-foreground">{formatMinorInr(item.lineTotalMinor)}</strong>
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={item.quantity <= 1}
                      onClick={() => void handleIncrementQty(item.id, item.quantity, -1)}
                      className="rounded border border-border bg-background px-2 py-1 font-bold disabled:opacity-40"
                    >
                      −
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleIncrementQty(item.id, item.quantity, 1)}
                      className="rounded border border-border bg-background px-2 py-1 font-bold"
                    >
                      +
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(item.id)}
                      aria-label={`Remove ${item.label}`}
                      className="rounded border border-border bg-background p-1.5 text-destructive hover:bg-destructive/10"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}
