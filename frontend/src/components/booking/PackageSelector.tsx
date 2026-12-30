'use client'

import { formatInrAmount } from '@/lib/formatters'
import type { TravelPackage } from '@/types'

export function PackageSelector({
  packages,
  disabled = false,
  onSelect,
}: {
  packages: TravelPackage[]
  disabled?: boolean
  onSelect: (pkgId: string) => void
}) {
  if (packages.length === 0) return null

  return (
    <section className="mb-8">
      <h2 className="mb-3 font-display text-lg font-bold text-foreground">Curated Planning Packages</h2>
      <div className="grid gap-4 md:grid-cols-3">
        {packages.map((pkg) => (
          <div
            key={pkg._id}
            className="flex flex-col justify-between rounded-2xl border border-border bg-card p-5 shadow-sm"
          >
            <div>
              <span className="inline-block rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary uppercase">
                {pkg.availabilityMode.replaceAll('_', ' ')}
              </span>
              <h3 className="mt-2 font-display text-base font-bold text-foreground">{pkg.title}</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                {pkg.destination} · {pkg.durationDays} days
              </p>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{pkg.summary}</p>
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-border pt-3">
              <span className="text-sm font-bold text-foreground">
                Est. {formatInrAmount(pkg.estimatedPriceInr)}
              </span>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onSelect(pkg._id)}
                className="rounded-full bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:bg-primary hover:text-white disabled:opacity-50"
              >
                Select Package
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
