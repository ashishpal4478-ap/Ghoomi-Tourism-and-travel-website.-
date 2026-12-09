'use client'

import {
  LayoutDashboard,
  Luggage,
  Route,
  Plane,
  BedDouble,
  Utensils,
  Ticket,
  Bell,
  ShieldCheck,
  Headset,
  Settings,
  Wallet,
  LogOut,
  X
} from 'lucide-react'

import Link from 'next/link'
import s from './dashboard.module.css'

// ==========================================
// SIDEBAR NAVIGATION ITEMS
// ==========================================

const items = [
  ['Dashboard', '/dashboard', LayoutDashboard],
  ['Explore Destinations', '/destinations', Route],
  ['My Trips', '/trips', Luggage],
  ['Plan a Trip', '#planner', Plane],
  ['Accommodation', '#stays', BedDouble],
  ['Food & Activities', '#food', Utensils],
  ['My Bookings', '/bookings', Ticket],
  ['Notifications', '#notifications', Bell],
  ['Safety & SOS', '/safety', ShieldCheck],
  ['Customer Support', '/contact', Headset],
  ['Profile & Security', '/profile', Settings]
] as const

export default function DashboardSidebar({
  open,
  onClose,
  onLogout,
  busy,
  preview,
  unread
}: {
  open: boolean
  onClose: () => void
  onLogout: () => void
  busy: boolean
  preview: boolean
  unread: number | null
}) {

  return (
    <>

      {/* =====================================
          MOBILE BACKGROUND OVERLAY
      ===================================== */}

      <button
        type="button"
        aria-label="Close navigation"
        className={`${s.scrim} ${
          open ? s.scrimOpen : ''
        }`}
        onClick={onClose}
        tabIndex={-1}
      />

      {/* =====================================
          SIDEBAR OPEN / CLOSE CONTAINER
      ===================================== */}

      <aside
        id="dashboard-sidebar"
        className={`${s.sidebar} ${
          open ? s.sidebarOpen : s.sidebarClosed
        }`}
        aria-hidden={!open}
        inert={!open}
      >

        {/* Mobile Close Button */}

        <button
          type="button"
          className={s.mobileClose}
          onClick={onClose}
          aria-label="Close navigation"
        >
          <X size={22} />
        </button>

        {/* =====================================
            SIDEBAR NAVIGATION
        ===================================== */}

        <nav aria-label="Dashboard navigation">

          {items.map(([label, href, Icon], i) => (

            <Link
              key={label}
              href={href}
              onClick={() => {
                if (window.innerWidth <= 900) {
                  onClose()
                }
              }}
              className={
                i === 0 ? s.activeNav : s.navItem
              }
            >

              <Icon size={20} />

              <span>{label}</span>

              {label === 'Notifications' &&
                unread !== null &&
                unread > 0 && (
                  <b>{unread}</b>
                )}

            </Link>

          ))}

        </nav>

        {/* =====================================
            COMING SOON — TRAVEL WALLET
        ===================================== */}

        <div className={s.soon}>

          <small>COMING SOON</small>

          <span>

            <Wallet size={18} />

            Travel Wallet

            <em>Soon</em>

          </span>

        </div>

        {/* =====================================
            LOGOUT BUTTON
        ===================================== */}

        <button
          type="button"
          className={s.logout}
          disabled={busy || preview}
          onClick={onLogout}
        >

          <LogOut size={19} />

          {busy ? 'Signing out…' : 'Logout'}

        </button>

      </aside>

    </>
  )
}