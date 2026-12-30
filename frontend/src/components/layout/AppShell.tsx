'use client'

import {
  CalendarCheck2,
  Compass,
  LayoutDashboard,
  LogOut,
  Mail,
  MessageSquareHeart,
  Route,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useState, type ReactNode } from 'react'

import { useToast } from '@/components/common/ToastProvider'
import { useSessionUser } from '@/hooks/useSessionUser'
import { LOGOUT_REDIRECT, signOut } from '@/lib/auth-session'
import { cn } from '@/lib/utils'

const NAV_ITEMS = [
  { href: '/destinations', label: 'Destinations', icon: Compass },
  { href: '/trips', label: 'Trips', icon: Route },
  { href: '/bookings', label: 'Bookings', icon: CalendarCheck2 },
  { href: '/safety', label: 'Safety', icon: ShieldAlert },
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
  const { user, setUser, loading } = useSessionUser(pathname)
  const [loggingOut, setLoggingOut] = useState(false)

  const handleLogout = async () => {
    if (loggingOut) return
    setLoggingOut(true)
    try {
      await signOut()
      setUser(null)
      showToast({ type: 'info', title: 'Signed out', message: 'Logged out successfully.' })
      router.replace(LOGOUT_REDIRECT)
      router.refresh()
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Logout failed',
        message: err instanceof Error ? err.message : 'Unable to sign out. Please try again.',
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
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link href={user?.role === 'USER' ? '/dashboard' : '/destinations'} className="flex items-center gap-3 focus-visible:outline-primary">
            <Image
              src="/brand/ghoomi-logo-navy.png"
              alt="GHOOMI — Explore More"
              width={136}
              height={68}
              className="h-9 w-auto object-contain"
              priority
            />
          </Link>

          <nav aria-label="Primary navigation" className="flex flex-wrap items-center gap-1 sm:gap-1.5">
            {user?.role === 'USER' && (
              <Link
                href="/dashboard"
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors sm:text-sm',
                  pathname === '/dashboard'
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                )}
              >
                <LayoutDashboard aria-hidden="true" className="size-4" />
                Dashboard
              </Link>
            )}
            {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
              const active = pathname === href || pathname.startsWith(`${href}/`)
              return (
                <Link
                  key={href}
                  href={href}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors sm:text-sm',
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
            {user?.role === 'ADMIN' && (
              <Link
                href="/admin"
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors sm:text-sm',
                  pathname === '/admin' || pathname.startsWith('/admin/')
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                )}
              >
                <ShieldCheck aria-hidden="true" className="size-4" />
                Admin
              </Link>
            )}
          </nav>

          <div className="flex items-center gap-2">
            {!loading && user ? (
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
