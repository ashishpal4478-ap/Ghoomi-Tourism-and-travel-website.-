'use client'

import { CheckCircle2, CircleAlert, Loader2, Star } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useState, type FormEvent } from 'react'
import { GhoomiAppShell } from '@/components/ghoomi/app-shell'
import { useToast } from '@/components/ghoomi/toast-provider'
import { authApi, type AuthUser } from '@/services/auth-api'
import { ghoomiApi, type ReviewRecord } from '@/services/ghoomi-api'

export default function ReviewsPage() {
  const { showToast } = useToast()
  const [user, setUser] = useState<AuthUser | null>(null)
  const [reviews, setReviews] = useState<ReviewRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [status, setStatus] = useState<string | null>(null)

  const [destinationOrService, setDestinationOrService] = useState('')
  const [rating, setRating] = useState(5)
  const [title, setTitle] = useState('')
  const [comment, setComment] = useState('')

  useEffect(() => {
    let active = true
    Promise.all([
      ghoomiApi.getReviews().catch(() => ({ success: true as const, reviews: [] })),
      authApi.me().catch(() => null),
    ])
      .then(([revRes, meRes]) => {
        if (!active) return
        setReviews(revRes.reviews || [])
        setUser(meRes?.user || null)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (submitting) return
    setError(null)
    setStatus(null)
    if (!destinationOrService.trim() || comment.trim().length < 5) {
      const msg = 'Invalid information. Please check your details.'
      setError(msg)
      showToast({ type: 'error', title: 'Check your details', message: msg })
      return
    }
    setSubmitting(true)

    try {
      const res = await ghoomiApi.createReview({
        destinationOrService: destinationOrService.trim(),
        rating,
        title: title.trim(),
        comment: comment.trim(),
      })
      setReviews((prev) => [res.review, ...prev])
      const msg = res.message || 'Review submitted successfully!'
      setStatus(msg)
      showToast({ type: 'success', title: 'Review posted', message: msg })
      setDestinationOrService('')
      setTitle('')
      setComment('')
      setRating(5)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Something went wrong. Please try again.'
      setError(msg)
      showToast({ type: 'error', title: 'Submission failed', message: msg })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <GhoomiAppShell
      title="Traveller Reviews"
      subtitle="Read authentic experiences from GHOOMI travellers and share your feedback after signing in."
    >
      <div className="grid gap-6 lg:grid-cols-5">
        <section className="rounded-2xl border border-border bg-card p-6 shadow-sm lg:col-span-2">
          <h2 className="mb-4 font-display text-lg font-bold text-foreground">Write a Review</h2>
          {!user ? (
            <div className="space-y-3 text-sm text-muted-foreground">
              <p>Please register or login first to post a verified traveller review.</p>
              <Link
                href="/login"
                className="inline-flex h-10 items-center rounded-full bg-primary px-5 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
              >
                Login to Review
              </Link>
            </div>
          ) : (
            <form noValidate onSubmit={handleSubmit} className="space-y-4">
              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-foreground">Destination or Service</span>
                <input
                  type="text"
                  required
                  value={destinationOrService}
                  onChange={(e) => setDestinationOrService(e.target.value)}
                  placeholder="e.g. Jaipur Heritage Tour"
                  className="recovery-input text-sm"
                />
              </label>

              <div>
                <span className="mb-1.5 block text-xs font-semibold text-foreground">Rating</span>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      aria-label={`Rate ${n} stars`}
                      onClick={() => setRating(n)}
                      className="rounded-lg p-1.5 transition-colors hover:bg-muted"
                    >
                      <Star
                        className={n <= rating ? 'size-5 fill-amber-400 text-amber-400' : 'size-5 text-muted-foreground'}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-foreground">Headline (optional)</span>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Memorable mountain trip"
                  className="recovery-input text-sm"
                />
              </label>

              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-foreground">Your Review</span>
                <textarea
                  required
                  rows={4}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Share what stood out about your experience..."
                  className="recovery-input text-sm"
                />
              </label>

              {error && (
                <p role="alert" className="flex items-center gap-2 rounded-lg border border-destructive/20 bg-destructive/[0.06] px-3 py-2.5 text-xs font-medium text-destructive">
                  <CircleAlert aria-hidden="true" className="size-4 shrink-0" />
                  {error}
                </p>
              )}

              {status && (
                <p role="status" className="flex items-center gap-2 rounded-lg border border-teal-200 bg-teal-50 px-3 py-2.5 text-xs font-medium text-teal-800">
                  <CheckCircle2 aria-hidden="true" className="size-4 shrink-0" />
                  {status}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground shadow-[0_8px_20px_-8px_rgb(37_99_235/0.55)] transition hover:bg-primary/90 disabled:opacity-60"
              >
                {submitting && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}
                {submitting ? 'Submitting...' : 'Submit Review'}
              </button>
            </form>
          )}
        </section>

        <section className="space-y-4 lg:col-span-3">
          <h2 className="font-display text-lg font-bold text-foreground">Community Feedback</h2>
          {loading ? (
            <div className="flex items-center gap-3 rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground shadow-sm">
              <Loader2 aria-hidden="true" className="size-4 animate-spin text-primary" />
              Loading reviews...
            </div>
          ) : reviews.length === 0 ? (
            <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground shadow-sm">
              No reviews yet. Be the first traveller to leave a review!
            </div>
          ) : (
            reviews.map((rev) => (
              <article key={rev.id} className="rounded-2xl border border-border bg-card p-5 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-foreground">{rev.title || rev.destinationOrService}</p>
                    <p className="text-xs text-muted-foreground">
                      {rev.destinationOrService} · by {rev.authorName}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 text-amber-500" aria-label={`${rev.rating} out of 5 stars`}>
                    {Array.from({ length: rev.rating }).map((_, idx) => (
                      <Star key={idx} className="size-4 fill-amber-400 text-amber-400" />
                    ))}
                  </div>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-foreground/90">{rev.comment}</p>
                <p className="mt-2 text-[11px] text-muted-foreground">
                  {new Date(rev.createdAt).toLocaleDateString()}
                </p>
              </article>
            ))
          )}
        </section>
      </div>
    </GhoomiAppShell>
  )
}
