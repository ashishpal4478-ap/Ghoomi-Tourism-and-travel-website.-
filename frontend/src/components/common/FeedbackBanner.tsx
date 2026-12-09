'use client'

import { CheckCircle2, CircleAlert, Loader2, Shield } from 'lucide-react'
import Link from 'next/link'

export function FeedbackBanner({
  error,
  status,
}: {
  error?: string | null
  status?: string | null
}) {
  return (
    <>
      {error && (
        <p
          role="alert"
          className="flex items-center gap-2 rounded-lg border border-destructive/20 bg-destructive/[0.06] px-3 py-2.5 text-xs font-medium text-destructive"
        >
          <CircleAlert aria-hidden="true" className="size-4 shrink-0" />
          {error}
        </p>
      )}

      {status && (
        <p
          role="status"
          className="flex items-center gap-2 rounded-lg border border-teal-200 bg-teal-50 px-3 py-2.5 text-xs font-medium text-teal-800"
        >
          <CheckCircle2 aria-hidden="true" className="size-4 shrink-0" />
          {status}
        </p>
      )}
    </>
  )
}

export function LoadingCard({ message = 'Loading...' }: { message?: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-border bg-card p-8 text-sm text-muted-foreground shadow-sm">
      <Loader2 aria-hidden="true" className="size-5 animate-spin text-primary" />
      {message}
    </div>
  )
}

export function AuthRequiredCard({
  title,
  message,
}: {
  title: string
  message: string
}) {
  return (
    <div className="rounded-2xl border border-border bg-card p-8 shadow-sm">
      <div className="flex items-start gap-3">
        <Shield aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
        <div>
          <h2 className="font-display text-lg font-semibold text-foreground">{title}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{message}</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link
              href="/login"
              className="inline-flex h-10 items-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
            >
              Login
            </Link>
            <Link
              href="/signup"
              className="inline-flex h-10 items-center rounded-full border border-border bg-card px-5 text-sm font-semibold text-foreground hover:border-primary/40"
            >
              Create Account
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
