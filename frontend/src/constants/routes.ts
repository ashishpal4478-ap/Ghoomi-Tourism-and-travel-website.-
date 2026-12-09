export const PUBLIC_NAV_ITEMS = [
  { href: '/destinations', label: 'Destinations' },
  { href: '/trips', label: 'Trips' },
  { href: '/bookings', label: 'Bookings' },
  { href: '/safety', label: 'Safety' },
  { href: '/reviews', label: 'Reviews' },
  { href: '/contact', label: 'Contact' },
  { href: '/profile', label: 'Profile' },
] as const

export const PROTECTED_ROUTES = ['/dashboard', '/profile', '/trips', '/admin'] as const
