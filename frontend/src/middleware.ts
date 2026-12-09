import { NextResponse, type NextRequest } from 'next/server'

const PROTECTED_PREFIXES = ['/dashboard', '/profile', '/trips', '/admin']
const SESSION_COOKIE_NAME = 'ghoomi_session'

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1'])

function isSameHostDeployment(request: NextRequest): boolean {
  const configured = process.env.NEXT_PUBLIC_AUTH_API_BASE_URL?.trim()
  if (!configured) return true
  try {
    const apiHost = new URL(configured).hostname
    const reqHost = request.nextUrl.hostname
    if (apiHost === reqHost) return true
    return LOOPBACK_HOSTS.has(apiHost) && LOOPBACK_HOSTS.has(reqHost)
  } catch {
    return false
  }
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  )

  if (!isProtected) {
    return NextResponse.next()
  }

  // Enforce server-side route guard when backend session cookie is visible on this host.
  // Backend endpoints remain independently protected by JWT signature + tokenVersion checks.
  if (isSameHostDeployment(request)) {
    const sessionCookie = request.cookies.get(SESSION_COOKIE_NAME)?.value
    if (!sessionCookie) {
      const loginUrl = new URL('/login', request.url)
      return NextResponse.redirect(loginUrl)
    }
  }

  return NextResponse.next()
}

export const config = {
  matcher: ['/dashboard/:path*', '/profile/:path*', '/trips/:path*', '/admin/:path*'],
}
