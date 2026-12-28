'use client'

import {
  Check,
  CircleAlert,
  Eye,
  EyeOff,
  type LucideIcon
} from 'lucide-react'

import {
  useId,
  useState,
  type InputHTMLAttributes
} from 'react'

import { cn } from '@/lib/utils'

// =========================================
// AUTH FIELD PROPERTIES
// =========================================

type AuthFieldProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'placeholder'
> & {
  label: string
  icon?: LucideIcon
  error?: string
  valid?: boolean
  invalid?: boolean
  sizeVariant?: 'default' | 'large'
}

// =========================================
// VALIDATION MESSAGE
// =========================================

export function FieldMessage({
  id,
  message,
  large = false
}: {
  id: string
  message?: string
  large?: boolean
}) {
  const [shown, setShown] = useState(message)

  if (message && message !== shown) {
    setShown(message)
  }

  return (
    <div
      className="field-message"
      data-show={Boolean(message)}
      aria-hidden={!message}
    >
      <div className="min-h-0 overflow-hidden">

        <p
          id={id}
          className={cn(
            'flex items-center gap-1 font-medium text-destructive',
            large
              ? 'pt-1.5 text-xs'
              : 'pt-1.5 text-[11px]'
          )}
        >

          <CircleAlert
            aria-hidden="true"
            className={cn(
              'shrink-0',
              large ? 'size-3.5' : 'size-3'
            )}
          />

          {shown}

        </p>

      </div>
    </div>
  )
}

// =========================================
// AUTHENTICATION INPUT FIELD
// =========================================

export function AuthField({
  label,
  icon: Icon,
  error,
  valid,
  invalid,
  type = 'text',
  className,
  style,
  sizeVariant = 'default',
  'aria-describedby': describedBy,
  ...props
}: AuthFieldProps) {

  const id = useId()
  const errorId = `${id}-error`

  const [revealed, setRevealed] = useState(false)

  const isPassword = type === 'password'
  const large = sizeVariant === 'large'

  const state =
    error || invalid
      ? 'error'
      : valid
        ? 'valid'
        : 'idle'

  return (
    <div
      className={cn('relative', className)}
      style={style}
    >

      <div className="relative">

        {/* INPUT FIELD */}

        <input
          id={id}
          data-state={state}

          type={
            isPassword && revealed
              ? 'text'
              : type
          }

          placeholder=" "

          aria-invalid={state === 'error'}

          aria-describedby={
            cn(error && errorId, describedBy) ||
            undefined
          }

          className={cn(

            'peer w-full border-0 border-b bg-transparent text-foreground outline-none transition-[border-color] duration-300',

            // Balanced input dimensions

            large
              ? 'h-[50px] pt-4 text-[15px]'
              : 'h-12 pt-4 text-sm',

            // Dynamic spacing for optional icons

            isPassword
              ? large
                ? 'pr-16'
                : 'pr-14'
              : Icon || valid
                ? 'pr-8'
                : 'pr-0',

            // Border styling

            'border-foreground/20',
            'hover:border-foreground/35',
            'focus:border-foreground/10',

            // Validation styling

            'data-[state=error]:border-destructive/60',
            'data-[state=valid]:border-secondary/50',

            // Neutral browser autofill background

            large &&
            '[&:-webkit-autofill]:[-webkit-box-shadow:0_0_0_1000px_#f8fafc_inset]'

          )}

          {...props}
        />

        {/* FLOATING LABEL */}

        <label
          htmlFor={id}

          className={cn(

            'pointer-events-none absolute top-1/2 left-0 origin-left -translate-y-1/2 text-muted-foreground transition-all duration-300',

            'text-sm',

            large
              ? 'peer-focus:top-2 peer-focus:text-xs'
              : 'peer-focus:top-2 peer-focus:text-[11px]',

            large
              ? 'peer-[:not(:placeholder-shown)]:top-2 peer-[:not(:placeholder-shown)]:text-xs'
              : 'peer-[:not(:placeholder-shown)]:top-2 peer-[:not(:placeholder-shown)]:text-[11px]',

            'peer-focus:text-primary',

            'peer-data-[state=error]:text-destructive'

          )}
        >

          {label}

        </label>

        {/* ANIMATED UNDERLINE */}

        <span
          aria-hidden="true"

          className="
            absolute
            bottom-0
            left-0
            h-[1.5px]
            w-full
            origin-left
            scale-x-0
            bg-primary
            transition-[scale,background-color]
            duration-500
            ease-[cubic-bezier(0.65,0,0.35,1)]
            peer-focus:scale-x-100
            peer-data-[state=error]:bg-destructive
          "
        />

        {/* INPUT AND VALIDATION ICONS */}

        <span
          aria-hidden="true"

          className={cn(

            'pointer-events-none absolute',

            large
              ? 'bottom-3 size-[18px]'
              : 'bottom-3 size-4',

            isPassword
              ? large
                ? 'right-10'
                : 'right-7'
              : 'right-0.5'

          )}
        >

          {/* Render field icon only when provided */}

          {!isPassword && Icon && (

            <Icon
              strokeWidth={1.8}

              className={cn(

                'absolute inset-0 text-muted-foreground transition-[opacity,scale] duration-300',

                large
                  ? 'size-[18px]'
                  : 'size-4',

                state === 'valid'
                  ? 'scale-50 opacity-0'
                  : 'scale-100 opacity-100',

                state === 'error' &&
                'text-destructive/80'

              )}
            />

          )}

          <Check
            strokeWidth={2.5}

            className={cn(

              'absolute inset-0 text-secondary transition-[opacity,scale] duration-300',

              large
                ? 'size-[18px]'
                : 'size-4',

              state === 'valid'
                ? 'scale-100 opacity-100'
                : 'scale-50 opacity-0'

            )}
          />

        </span>

        {/* PASSWORD VISIBILITY BUTTON */}

        {isPassword && (

          <button
            type="button"

            onClick={() =>
              setRevealed((v) => !v)
            }

            aria-label={
              revealed
                ? `Hide ${label.toLowerCase()}`
                : `Show ${label.toLowerCase()}`
            }

            aria-pressed={revealed}

            className={cn(

              'absolute right-0 rounded-md text-muted-foreground transition-colors hover:text-primary focus-visible:text-primary focus-visible:outline-2 focus-visible:outline-primary',

              large
                ? 'bottom-0 flex size-10 items-center justify-center'
                : 'bottom-2.5 p-0.5'

            )}
          >

            {revealed ? (

              <EyeOff
                className={
                  large
                    ? 'size-[18px]'
                    : 'size-4'
                }
              />

            ) : (

              <Eye
                className={
                  large
                    ? 'size-[18px]'
                    : 'size-4'
                }
              />

            )}

          </button>

        )}

      </div>

      {/* VALIDATION MESSAGE */}

      <FieldMessage
        id={errorId}
        message={error}
        large={large}
      />

    </div>
  )
}