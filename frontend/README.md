# GHOOMI — Next.js Frontend (`frontend/`)

Next.js `16.5.0` (App Router, React `19`, TypeScript) web client for GHOOMI Tourism & Travels (`http://localhost:3000`).

## 1. Setup & Run Commands

1. Copy `.env.example` to `frontend/.env.local` and set:
   ```env
   NEXT_PUBLIC_AUTH_API_BASE_URL=http://localhost:5000/api/v1
   ```
2. Install, verify, and run:
   ```powershell
   npm --prefix frontend install
   npm --prefix frontend run typecheck
   npm --prefix frontend run build
   npm --prefix frontend run dev
   ```

## 2. Implemented App Router Pages (`src/app/`)

- **Public & Auth Pages:** `/`, `/login`, `/signup`, `/verify-otp`, `/forgot-password`, `/reset-password`, `/oauth/complete`, `/reviews`, `/contact`
- **Protected Pages (`src/middleware.ts` + server `authApi.me()` verification):** `/dashboard` (`USER`), `/profile` (`USER`, `PARTNER_APPLICANT`, `ADMIN`), `/bookings`

## 3. Code Organization (`src/`)

- `src/components/auth/` — Variation 3 slanted glass auth UI (`auth-card.tsx`, `login-form.tsx`, `signup-form.tsx`), OTP modals (`email-login-modal.tsx`), Google OAuth popup/redirect hook (`use-google-auth.ts`), shared controls & validation
- `src/components/booking/` — Modular booking flow (`PackageSelector.tsx`, `BookingForm.tsx`, `PassengerList.tsx`, `BookingsList.tsx`)
- `src/components/common/` & `src/components/layout/` — Shared `FeedbackBanner`, `LoadingCard`, `AuthRequiredCard`, `ToastProvider`, and `AppShell` (`ghoomi/*` re-exports preserved)
- `src/components/dashboard/` — User dashboard (`Dashboard.tsx`, `DashboardSections.tsx`, `dashboard-utils.ts`, `DashboardHeader.tsx`, `DashboardSidebar.tsx`)
- `src/components/landing/` — Public landing experience (`LandingPage.tsx`, `content.ts`)
- `src/hooks/`, `src/types/`, `src/constants/` — `useOtpCountdown`, `useSessionUser`, shared TypeScript definitions, travel & route constants
- `src/services/` — `auth-api.ts` (CSRF double-submit `X-XSRF-TOKEN` + `credentials: 'include'`) and `ghoomi-api.ts`
- `src/lib/` — `utils.ts` (`cn`) and `formatters.ts` (date, currency, idempotency helpers)
- `next.config.mjs` & `src/middleware.ts` — Runtime CSP, `X-Frame-Options`, HSTS, `Permissions-Policy`, and cookie route protection
