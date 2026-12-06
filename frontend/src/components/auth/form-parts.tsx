import { Check, CircleAlert, Loader2, Mail } from 'lucide-react'
import type { CSSProperties, ReactNode } from 'react'
import { cn } from '@/lib/utils'

type SizeVariant = 'default' | 'large'

// =========================================
// 01. STAGGER ANIMATION
// =========================================

export function staggerStyle(
  i: number,
  dir: 1 | -1
): CSSProperties {
  return {
    ['--i' as string]: i,
    ['--dir' as string]: dir
  }
}

// =========================================
// 02. AUTHENTICATION FORM CONTAINER
// =========================================

export function FormShell({
  active,
  className,
  children,
  sizeVariant = 'default'
}: {
  active: boolean
  className?: string
  children: ReactNode
  sizeVariant?: SizeVariant
}) {
  const large = sizeVariant === 'large'

  return (
    <div
      data-active={active}
      inert={!active}
      className={cn(
        'ghoomi-auth-form stagger-group flex min-h-0 flex-col justify-start overflow-visible md:overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',

        large
          ? 'px-5 py-5 sm:px-7 md:px-8 md:py-5 lg:px-10'
          : 'px-6 py-6 sm:px-10 md:px-10 md:py-4 lg:px-12',

        className
      )}
    >
      <div
        className={cn(
          'my-auto mx-auto w-full',

          large
            ? 'max-w-[460px]'
            : 'max-w-sm'
        )}
      >
        {children}
      </div>
    </div>
  )
}

// =========================================
// 03. COLLAPSIBLE CONTENT
// =========================================

export function Collapsible({
  open,
  className,
  children
}: {
  open: boolean
  className?: string
  children: ReactNode
}) {
  return (
    <div
      className={cn('collapsible', className)}
      data-open={open}
      inert={!open}
      aria-hidden={!open}
    >
      <div className="-m-1 min-h-0 overflow-hidden p-1">
        {children}
      </div>
    </div>
  )
}

// =========================================
// 04. PRIMARY AUTHENTICATION BUTTON
// =========================================

export function PrimaryButton({
  children,
  loading = false,
  sizeVariant = 'default'
}: {
  children: ReactNode
  loading?: boolean
  sizeVariant?: SizeVariant
}) {
  const large = sizeVariant === 'large'

  return (
    <button
      type="submit"
      disabled={loading}
      aria-busy={loading}
      className={cn(
        'relative flex w-full items-center justify-center gap-2 overflow-hidden rounded-full bg-primary font-semibold text-primary-foreground',

        large
          ? 'h-11 px-4 text-sm'
          : 'h-11 text-sm',

        'shadow-[0_8px_20px_-8px_rgb(37_99_235/0.55)]',

        'transition-[translate,scale,box-shadow,background-color] duration-200 ease-out',

        'hover:-translate-y-0.5 hover:bg-primary/90',

        'hover:shadow-[0_14px_28px_-10px_rgb(37_99_235/0.6)]',

        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',

        'active:translate-y-0 active:scale-[0.98]',

        'disabled:cursor-progress disabled:hover:translate-y-0',

        'motion-reduce:transition-none motion-reduce:hover:translate-y-0'
      )}
    >
      {loading && (
        <Loader2
          aria-hidden="true"
          className={cn(
            'animate-spin',
            large ? 'size-[18px]' : 'size-4'
          )}
        />
      )}

      {children}
    </button>
  )
}

// =========================================
// 05. OFFICIAL GOOGLE ICON
// =========================================

function GoogleMark({
  large = false
}: {
  large?: boolean
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={cn(
        'shrink-0',
        large ? 'size-[18px]' : 'size-4'
      )}
    >
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.5c-.24 1.4-1.66 4.1-5.5 4.1-3.31 0-6-2.74-6-6.1s2.690-6.1 6-6.1c1.88 0 3.15.8 3.87 1.49l2.64-2.54C16.84 3.38 14.65 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.54 0 9.21-3.9 9.21-9.38 0-.63-.07-1.11-.15-1.6H12z"
      />

      <path
        fill="#4285F4"
        d="M21.21 12.22c0-.63-.07-1.11-.15-1.6H12v3.9h5.5a4.7 4.7 0 0 1-2.04 3.08l3.16 2.45c1.85-1.71 2.6-4.230 2.6-7.83z"
      />

      <path
        fill="#FBBC05"
        d="M6.32 14.3A6 6 0 0 1 6 12.1c0-.77.13-1.5.36-2.2L3.1 7.38A9.56 9.56 0 0 0 2.4 12c0 1.55.37 3.01 1.03 4.3l2.89-2z"
      />

      <path
        fill="#34A853"
        d="M12 21.6c2.6 0 4.78-.86 6.37-2.35l-3.160-2.45c-.85.59-1.98 1-3.21 1-2.46 0-4.55-1.66-5.3-3.9l-3.27 2.4C5.03 19.4 8.25 21.6 12 21.6z"
      />
    </svg>
  )
}

// =========================================
// 06. GOOGLE AUTHENTICATION BUTTON
// =========================================

export function GoogleButton({
  onClick,
  disabled = false,
  sizeVariant = 'default'
}: {
  onClick?: () => void
  disabled?: boolean
  sizeVariant?: SizeVariant
}) {
  const large = sizeVariant === 'large'

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'flex w-full items-center justify-center gap-2.5 rounded-full border border-border bg-card font-medium text-foreground',

        large
          ? 'h-11 px-4 text-sm'
          : 'h-11 text-sm',

        'transition-[translate,scale,border-color,background-color,box-shadow] duration-200 ease-out',

        'hover:-translate-y-0.5 hover:border-primary/40 hover:bg-primary/[0.03]',

        'hover:shadow-[0_8px_20px_-12px_rgb(23_32_51/0.25)]',

        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',

        'active:translate-y-0 active:scale-[0.98]',

        'disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0',

        'motion-reduce:transition-none motion-reduce:hover:translate-y-0'
      )}
    >
      <GoogleMark large={large} />

      Continue with Gmail
    </button>
  )
}

// =========================================
// 07. EMAIL AUTHENTICATION BUTTON
// =========================================

export function EmailButton({
  onClick,
  disabled = false,
  sizeVariant = 'default'
}: {
  onClick: () => void
  disabled?: boolean
  sizeVariant?: SizeVariant
}) {
  const large = sizeVariant === 'large'

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'flex w-full items-center justify-center gap-2.5 rounded-full border border-border bg-card font-medium text-foreground',

        large
          ? 'h-11 px-4 text-sm'
          : 'h-11 text-sm',

        'transition-[translate,scale,border-color,background-color,box-shadow] duration-200 ease-out',

        'hover:-translate-y-0.5 hover:border-primary/40 hover:bg-primary/[0.03]',

        'hover:shadow-[0_8px_20px_-12px_rgb(23_32_51/0.25)]',

        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',

        'active:translate-y-0 active:scale-[0.98]',

        'disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0',

        'motion-reduce:transition-none motion-reduce:hover:translate-y-0'
      )}
    >
      <Mail
        aria-hidden="true"
        strokeWidth={1.8}
        className={cn(
          'shrink-0',
          large ? 'size-5' : 'size-4'
        )}
      />

      Continue with Email
    </button>
  )
}

// =========================================
// 08. OR DIVIDER
// =========================================

export function Divider({
  sizeVariant = 'default'
}: {
  sizeVariant?: SizeVariant
} = {}) {
  const large = sizeVariant === 'large'

  return (
    <div
      className={cn(
        'flex items-center gap-3 tracking-[0.2em] text-muted-foreground uppercase',

        large
          ? 'py-1 text-xs'
          : 'text-[11px]'
      )}
    >
      <span className="h-px flex-1 bg-border" />

      or

      <span className="h-px flex-1 bg-border" />
    </div>
  )
}

// =========================================
// 09. REMEMBER ME CHECKBOX
// =========================================

export function Checkbox({
  name,
  label,
  sizeVariant = 'default'
}: {
  name: string
  label: string
  sizeVariant?: SizeVariant
}) {
  const large = sizeVariant === 'large'

  return (
    <label
      className={cn(
        'group inline-flex cursor-pointer items-center gap-2 text-muted-foreground select-none',

        large
          ? 'min-h-8 text-sm'
          : 'text-xs'
      )}
    >
      <input
        type="checkbox"
        name={name}
        className="sr-only"
      />

      <span
        aria-hidden="true"
        className={cn(
          'flex shrink-0 items-center justify-center rounded-[5px] border border-foreground/25 bg-card',

          large
            ? 'size-5'
            : 'size-4',

          'transition-all duration-200',

          'group-hover:border-primary/60',

          'group-has-checked:border-primary group-has-checked:bg-primary',

          'group-has-focus-visible:ring-2 group-has-focus-visible:ring-primary/30'
        )}
      >
        <Check
          strokeWidth={3.5}
          className={cn(
            'scale-50 text-primary-foreground opacity-0 transition-all duration-200',

            large
              ? 'size-3'
              : 'size-2.5',

            'group-has-checked:scale-100 group-has-checked:opacity-100'
          )}
        />
      </span>

      {label}
    </label>
  )
}

// =========================================
// 10. FORM ERROR ALERT
// =========================================

export function FormAlert({
  message,
  sizeVariant = 'default'
}: {
  message: string | null
  sizeVariant?: SizeVariant
}) {
  return (
    <Collapsible open={Boolean(message)}>
      <p
        role="alert"
        className={cn(
          'mt-3 flex items-center gap-2 rounded-lg border border-destructive/20 bg-destructive/[0.06] px-3 py-2.5 font-medium text-destructive',

          sizeVariant === 'large'
            ? 'text-[13px] leading-relaxed'
            : 'text-xs'
        )}
      >
        <CircleAlert
          aria-hidden="true"
          className="size-4 shrink-0"
        />

        {message ?? 'Incorrect email or password'}
      </p>
    </Collapsible>
  )
}

// =========================================
// 11. FORM SUCCESS STATUS
// =========================================

export function FormStatus({
  message,
  sizeVariant = 'default'
}: {
  message: string | null
  sizeVariant?: SizeVariant
}) {
  return (
    <p
      role="status"
      aria-live="polite"
      className={cn(
        'min-h-4 text-center font-medium text-secondary',

        sizeVariant === 'large'
          ? 'text-[13px]'
          : 'text-xs'
      )}
    >
      {message}
    </p>
  )
}