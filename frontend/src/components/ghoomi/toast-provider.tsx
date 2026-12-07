'use client'

import { CheckCircle2, CircleAlert, Info, X } from 'lucide-react'
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

export type ToastType = 'success' | 'error' | 'info'

export type ToastItem = {
  id: string
  type: ToastType
  title?: string
  message: string
}

type ToastContextValue = {
  showToast: (toast: Omit<ToastItem, 'id'>) => void
  dismissToast: (id: string) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const showToast = useCallback(
    ({ type, title, message }: Omit<ToastItem, 'id'>) => {
      if (!message) return
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
      setToasts((prev) => [...prev.slice(-3), { id, type, title, message }])
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id))
      }, 5000)
    },
    []
  )

  return (
    <ToastContext.Provider value={{ showToast, dismissToast }}>
      {children}
      <div
        aria-live="polite"
        aria-label="Notifications"
        className="pointer-events-none fixed top-4 right-4 z-50 flex w-[min(92vw,390px)] flex-col gap-2.5"
      >
        {toasts.map((toast) => {
          const isError = toast.type === 'error'
          const isSuccess = toast.type === 'success'
          return (
            <div
              key={toast.id}
              role={isError ? 'alert' : 'status'}
              className={cn(
                'pointer-events-auto flex items-start gap-3 rounded-xl border bg-card p-3.5 shadow-[0_14px_34px_-12px_rgb(23_32_51/0.28)] transition-all duration-200',
                isError && 'border-red-200 bg-red-50/95 text-red-900',
                isSuccess && 'border-teal-200 bg-teal-50/95 text-teal-900',
                !isError && !isSuccess && 'border-blue-200 bg-blue-50/95 text-foreground'
              )}
            >
              {isError ? (
                <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-red-600" />
              ) : isSuccess ? (
                <CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-teal-700" />
              ) : (
                <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
              )}
              <div className="min-w-0 flex-1 text-xs">
                {toast.title && <p className="font-semibold">{toast.title}</p>}
                <p className={cn('leading-relaxed font-medium', toast.title && 'mt-0.5 opacity-90')}>
                  {toast.message}
                </p>
              </div>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => dismissToast(toast.id)}
                className="rounded p-0.5 opacity-60 transition-opacity hover:opacity-100"
              >
                <X className="size-3.5" />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) {
    return {
      showToast: () => {},
      dismissToast: () => {},
    }
  }
  return ctx
}
