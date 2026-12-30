'use client'

import Link from 'next/link'
import type { ReactNode } from 'react'
import {
    Luggage,
    Ticket,
    Bell,
    Heart,
    MapPin,
    RefreshCw,
    AlertCircle,
    LockKeyhole,
    UserRound,
    Compass,
    WifiOff,
    ShieldCheck,
    Clock,
} from 'lucide-react'

import s from './dashboard.module.css'

type EmptyKind =
    | 'bookings'
    | 'trips'
    | 'wishlist'
    | 'notifications'
    | 'packages'

const emptyIcons = {
    bookings: Ticket,
    trips: Luggage,
    wishlist: Heart,
    notifications: Bell,
    packages: MapPin,
}

type EmptyStateProps = {
    kind: EmptyKind
    title: string
    description: string
    actionLabel?: string
    actionHref?: string
}

export function EmptyState({
    kind,
    title,
    description,
    actionLabel,
    actionHref,
}: EmptyStateProps) {
    const Icon = emptyIcons[kind]

    return (
        <div className={s.statePanel}>
            <div className={s.stateIcon} aria-hidden="true">
                <Icon size={36} strokeWidth={1.5} />
            </div>

            <h3 className={s.stateTitle}>{title}</h3>

            <p className={s.stateDescription}>
                {description}
            </p>

            {actionLabel && actionHref && (
                <Link
                    href={actionHref}
                    className={s.statePrimaryButton}
                >
                    {actionLabel}
                </Link>
            )}
        </div>
    )
}

type ErrorStateProps = {
    title?: string
    description?: string
    onRetry: () => void
    retrying?: boolean
}

export function ErrorState({
    title = 'Looks like we took a wrong turn!',
    description = 'We could not load this information. Please try again.',
    onRetry,
    retrying = false,
}: ErrorStateProps) {
    return (
        <div className={s.statePanel} role="alert">
            <div
                className={`${s.stateIcon} ${s.stateErrorIcon}`}
                aria-hidden="true"
            >
                <AlertCircle size={36} strokeWidth={1.5} />
            </div>

            <h3 className={s.stateTitle}>{title}</h3>

            <p className={s.stateDescription}>
                {description}
            </p>

            <button
                type="button"
                className={s.statePrimaryButton}
                onClick={onRetry}
                disabled={retrying}
            >
                <RefreshCw
                    size={16}
                    aria-hidden="true"
                    className={retrying ? s.stateSpin : undefined}
                />

                {retrying ? 'Retrying...' : 'Try Again'}
            </button>
        </div>
    )
}

type SectionSkeletonProps = {
    count?: number
    variant?: 'card' | 'list'
}

export function SectionSkeleton({
    count = 3,
    variant = 'card',
}: SectionSkeletonProps) {
    return (
        <div
            role="status"
            aria-label="Loading content"
            aria-busy="true"
            className={
                variant === 'card'
                    ? s.stateSkeletonGrid
                    : s.stateSkeletonList
            }
        >
            {Array.from({ length: count }, (_, index) => (
                <div
                    key={index}
                    className={s.stateSkeletonCard}
                    aria-hidden="true"
                >
                    {variant === 'card' && (
                        <div className={s.stateSkeletonImage} />
                    )}

                    <div className={s.stateSkeletonTitle} />
                    <div className={s.stateSkeletonLine} />
                    <div className={s.stateSkeletonShort} />
                </div>
            ))}
        </div>
    )
}

export function DashboardSkeleton() {
    return (
        <div
            className={s.stateDashboardSkeleton}
            aria-busy="true"
            aria-label="Loading dashboard"
        >
            <div className={s.stateSkeletonHero}>
                <div className={s.stateSkeletonTitle} />
                <div className={s.stateSkeletonLine} />
                <div className={s.stateSkeletonShort} />
            </div>

            <SectionSkeleton count={3} variant="list" />

            <SectionSkeleton count={3} variant="card" />

            <SectionSkeleton count={2} variant="list" />
        </div>
    )
}

export function RefreshIndicator() {
    return (
        <div className={s.stateRefreshIndicator} role="status">
            <RefreshCw
                size={16}
                className={s.stateSpin}
                aria-hidden="true"
            />
            <span>Refreshing your dashboard...</span>
        </div>
    )
}

type SectionStateProps = {
    state: 'loading' | 'ready' | 'error'
    isEmpty: boolean
    loading: ReactNode
    empty: ReactNode
    error: ReactNode
    children: ReactNode
}

export function SectionState({
    state,
    isEmpty,
    loading,
    empty,
    error,
    children,
}: SectionStateProps) {
    if (state === 'loading') return <>{loading}</>

    if (state === 'error') return <>{error}</>

    if (isEmpty) return <>{empty}</>

    return <>{children}</>
}
// ==========================================
// SESSION EXPIRED STATE
// ==========================================

export function SessionExpiredState() {
    return (
        <div className={s.gate}>
            <div className={s.authStateCard}>
                <div className={s.stateIcon}>
                    <LockKeyhole size={36} strokeWidth={1.5} />
                </div>

                <h1>Session Expired</h1>

                <p role="alert">
                    Your session is no longer valid.
                    Please log in again to securely access
                    your account.
                </p>

                <Link
                    href="/login"
                    replace
                    className={s.statePrimaryButton}
                >
                    Login Again
                </Link>
            </div>
        </div>
    )
}

// ==========================================
// INCOMPLETE PROFILE STATE
// ==========================================

type IncompleteProfileProps = {
    missingFields: string[]
    onComplete: () => void
}

export function IncompleteProfileState({
    missingFields,
    onComplete,
}: IncompleteProfileProps) {
    return (
        <section className={s.profileStateBanner}>
            <div className={s.profileStateIcon}>
                <UserRound size={25} />
            </div>

            <div className={s.profileStateContent}>
                <h3>Complete your profile</h3>

                <p>
                    Add your missing details for a smoother
                    booking experience.
                </p>

                <small>
                    Missing: {missingFields.join(', ')}
                </small>
            </div>

            <button
                type="button"
                className={s.statePrimaryButton}
                onClick={onComplete}
            >
                Complete Profile
            </button>
        </section>
    )
}

// ==========================================
// FIRST DASHBOARD VISIT STATE
// ==========================================

type FirstTimeUserProps = {
    name: string
    profileComplete: boolean
    onCompleteProfile: () => void
    onDismiss: () => void
}

export function FirstTimeUserState({
    name,
    profileComplete,
    onCompleteProfile,
    onDismiss,
}: FirstTimeUserProps) {
    return (
        <section className={s.onboardingPanel}>
            <div className={s.onboardingHeader}>
                <div className={s.profileStateIcon}>
                    <Compass size={26} />
                </div>

                <div className={s.profileStateContent}>
                    <h2>
                        Welcome to Ghoomi{name ? `, ${name}` : ''}!
                    </h2>

                    <p>
                        Get started with your travel dashboard.
                    </p>
                </div>

                <button
                    type="button"
                    className={s.textButton}
                    onClick={onDismiss}
                >
                    Dismiss
                </button>
            </div>

            <div className={s.onboardingActions}>
                {!profileComplete && (
                    <button
                        type="button"
                        className={s.statePrimaryButton}
                        onClick={onCompleteProfile}
                    >
                        Complete Profile
                    </button>
                )}

                <a href="#packages" className={s.secondary}>
                    Explore Destinations
                </a>

                <a href="#planner" className={s.secondary}>
                    Plan Your Trip
                </a>
            </div>
        </section>
    )
}
// ==========================================
// PHASE E — OFFLINE DASHBOARD STATE
// ==========================================

type OfflineStateProps = {
    lastSynced: number | null
    onRetry: () => void
    retrying?: boolean
    hasCachedData: boolean
}

export function OfflineState({
    lastSynced,
    onRetry,
    retrying = false,
    hasCachedData,
}: OfflineStateProps) {
    return (
        <section className={s.offlinePanel}>

            <div className={s.offlineHeader}>

                <div className={s.offlineIcon}>
                    <WifiOff size={28} strokeWidth={1.7} />
                </div>

                <div className={s.offlineContent}>
                    <h2>You're currently offline</h2>

                    <p>
                        Your internet connection appears to be
                        unavailable. Reconnect to access all
                        Ghoomi services.
                    </p>

                    <div className={s.offlineSync}>
                        <Clock size={15} />

                        <span>
                            {lastSynced
                                ? `Last successful update: ${new Date(
                                    lastSynced
                                ).toLocaleString('en-IN')}`
                                : 'No previous successful update'}
                        </span>
                    </div>
                </div>

                <button
                    type="button"
                    className={s.statePrimaryButton}
                    onClick={onRetry}
                    disabled={retrying}
                >
                    <RefreshCw
                        size={16}
                        className={
                            retrying
                                ? s.stateSpin
                                : undefined
                        }
                    />

                    {retrying ? 'Connecting...' : 'Try Again'}
                </button>

            </div>

            <div className={s.offlineInfo}>

                <ShieldCheck size={20} />

                <div>
                    <strong>Read-only mode</strong>

                    <p>
                        {hasCachedData
                            ? 'Previously loaded information remains available during this visit.'
                            : 'Reconnect to load your account information.'}
                    </p>

                    <p>
                        Booking requests, cancellations, profile
                        updates and live services require an
                        internet connection.
                    </p>
                </div>

            </div>

        </section>
    )
}
