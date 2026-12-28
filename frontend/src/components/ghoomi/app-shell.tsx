'use client'

import { CalendarCheck2, LogOut, Mail, MessageSquareHeart, UserCheck } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useState, type ReactNode } from 'react'
import { authApi, type AuthUser } from '@/services/auth-api'
import { useToast } from '@/components/ghoomi/toast-provider'
import { cn } from '@/lib/utils'
import { signOut, LOGOUT_REDIRECT } from '@/lib/auth-session'

const NAV_ITEMS = [
  { href: '/bookings', label: 'Bookings', icon: CalendarCheck2 },
  { href: '/reviews', label: 'Reviews', icon: MessageSquareHeart },
  { href: '/contact', label: 'Contact', icon: Mail },
  { href: '/profile', label: 'Profile', icon: UserCheck },
]

export function GhoomiAppShell({
  title,
  subtitle,
  children,
}: {
  title: string
  subtitle: string
  children: ReactNode
}) {
  const pathname = usePathname()
  const router = useRouter()
  const { showToast } = useToast()
  const [user, setUser] = useState<AuthUser | null>(null)
  const [authChecked, setAuthChecked] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)

  useEffect(() => {
    let active = true
    authApi
      .me()
      .then((res) => {
        if (active) setUser(res.user)
      })
      .catch(() => {
        if (active) setUser(null)
      })
      .finally(() => {
        if (active) setAuthChecked(true)
      })
    return () => {
      active = false
    }
  }, [pathname])

  const handleLogout = async () => {
    if (loggingOut) return

    setLoggingOut(true)

    try {
      await signOut()

      setUser(null)

      showToast({
        type: 'info',
        title: 'Signed out',
        message: 'Logged out successfully.',
      })

      router.replace(LOGOUT_REDIRECT)
      router.refresh()

    } catch (err) {
      showToast({
        type: 'error',
        title: 'Logout failed',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to sign out. Please try again.',
      })

    } finally {
      setLoggingOut(false)
    }
  }

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(55%_45%_at_20%_10%,rgb(37_99_235/0.07),transparent_70%),radial-gradient(45%_40%_at_85%_85%,rgb(15_118_110/0.06),transparent_70%)]"
      />
      <header className="sticky top-0 z-20 border-b border-border bg-card/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link href="/bookings" className="flex items-center gap-3 focus-visible:outline-primary">
            <Image
              src="/brand/ghoomi-logo-navy.png"
              alt="GHOOMI — Explore More"
              width={136}
              height={68}
              className="h-9 w-auto object-contain"
              priority
            />
          </Link>

          <nav aria-label="Primary navigation" className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
              const active = pathname === href
              return (
                <Link
                  key={href}
                  href={href}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-colors sm:text-sm',
                    active
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                  )}
                >
                  <Icon aria-hidden="true" className="size-4" />
                  {label}
                </Link>
              )
            })}
          </nav>

          <div className="flex items-center gap-2">
            {authChecked && user ? (
              <>
                <span className="hidden text-xs font-medium text-muted-foreground sm:inline">
                  Signed in as <strong className="text-foreground">{user.name}</strong>
                </span>
                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={loggingOut}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-destructive/40 hover:text-destructive disabled:opacity-60"
                >
                  <LogOut aria-hidden="true" className="size-3.5" />
                  {loggingOut ? 'Signing out...' : 'Logout'}
                </button>
              </>
            ) : (
              <Link
                href="/login"
                className="inline-flex items-center rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
              >
                Login / Sign Up
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="mb-8">
          <p className="text-xs font-semibold tracking-[0.22em] text-secondary uppercase">
            You Enjoy the Journey. Ghoomi Manages the Journey.
          </p>
          <h1 className="mt-2 font-display text-3xl font-bold text-foreground sm:text-4xl">{title}</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{subtitle}</p>
        </div>

        {children}
      </main>
    </div>
  )
}
