'use client'

import {
  Bell,
  ChevronDown,
  Menu,
  Search,
  User,
  LogOut
} from 'lucide-react'

import Image from 'next/image'
import Link from 'next/link'
import type { AuthUser } from '@/services/auth-api'
import s from './dashboard.module.css'

export default function DashboardHeader({
  user,
  unread,
  query,
  setQuery,
  menuOpen,
  onMenu,
  onLogout,
  busy,
  preview
}: {
  user: AuthUser | null
  unread: number | null
  query: string
  setQuery: (v: string) => void
  menuOpen: boolean
  onMenu: () => void
  onLogout: () => void
  busy: boolean
  preview: boolean
}) {

  return (
    <header className={s.header}>

      {/* =====================================
          LEFT SIDE — HAMBURGER MENU & LOGO
      ===================================== */}

      <div className={s.brand}>

        <button
          type="button"
          className={s.mobileMenu}
          onClick={onMenu}
          aria-label={
            menuOpen ? 'Close sidebar' : 'Open sidebar'
          }
          aria-expanded={menuOpen}
          aria-controls="dashboard-sidebar"
          title={
            menuOpen ? 'Close sidebar' : 'Open sidebar'
          }
        >
          <Menu size={22} strokeWidth={1.8} />
        </button>

        <Link
          href="/"
          aria-label="Ghoomi home"
        >
          <Image
            src="/brand/ghoomi-logo-navy.png"
            alt="Ghoomi"
            width={136}
            height={68}
            className={s.logo}
          />
        </Link>

      </div>

      {/* =====================================
          GLOBAL SEARCH
      ===================================== */}

      <form
        className={s.globalSearch}
        onSubmit={e => {
          e.preventDefault()

          document
            .getElementById('packages')
            ?.scrollIntoView({ behavior: 'auto' })
        }}
      >

        <Search size={19} />

        <input
          aria-label="Search travel packages"
          placeholder="Search destinations or travel packages..."
          value={query}
          onChange={e => setQuery(e.target.value)}
        />

        <button type="submit">
          Search
        </button>

      </form>

      {/* =====================================
          RIGHT SIDE CONTROLS
      ===================================== */}

      <div className={s.controls}>

        {/* Language and Currency */}

        <span className={s.currency}>
          EN · {user?.preferences?.currency || 'INR'}
        </span>

        {/* Notifications */}

        <a
          className={s.iconButton}
          href="#notifications"
          aria-label="Notifications"
        >

          <Bell size={21} />

          {unread !== null && unread > 0 && (
            <b className={s.badge}>
              {unread}
            </b>
          )}

        </a>

        {/* Profile Dropdown */}

        <details className={s.profile}>

          <summary>

            <span className={s.avatar}>

              {user?.name
                ?.trim()
                .split(/\s+/)
                .slice(0, 2)
                .map(v => v[0])
                .join('')
                .toUpperCase() || <User size={18} />}

            </span>

            <span className={s.profileName}>
              {user?.name || 'Preview'}
            </span>

            <ChevronDown size={16} />

          </summary>

          <div className={s.dropdown}>

            <strong>
              {user?.name || 'Dashboard preview'}
            </strong>

            {user && (
              <small>{user.email}</small>
            )}

            <Link href="/profile">
              My Profile & Settings
            </Link>

            <Link href="/bookings">
              My Bookings
            </Link>

            <Link href="/contact">
              Help & Support
            </Link>

            <button
              type="button"
              disabled={busy || preview}
              onClick={onLogout}
            >

              <LogOut size={16} />

              {busy ? 'Signing out…' : 'Logout'}

            </button>

          </div>

        </details>

      </div>

    </header>
  )
}