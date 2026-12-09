# GHOOMI — Frontend Development Guide (`frontend/`)

**Framework:** Next.js `16.5.0` (App Router, webpack build, React `19`, TypeScript `5.7.3`, Tailwind CSS v4)

---

## 1. Setup & Commands

```bash
# Install dependencies
npm --prefix frontend install

# Configure API base URL in gitignored frontend/.env.local:
# NEXT_PUBLIC_AUTH_API_BASE_URL=http://localhost:5000/api/v1

# Development, typecheck, production build & start
npm --prefix frontend run dev
npm --prefix frontend run typecheck
npm --prefix frontend run build
npm --prefix frontend run start
```

---

## 2. Route Map (`src/app/` — 18 Routes Built: 16 Static + 2 Dynamic)

| Route | Purpose | Notes |
|---|---|---|
| `/` | Public Landing Page (`LandingPage.tsx`) | Travel hero, categories, curated destination guide, role-aware CTAs (`USER` -> `/dashboard`, others -> `/profile`) |
| `/login` & `/signup` | Authentication views (`(authentication)/`) | `LoginForm` + `SignupForm` paired with `BrandPanel` diagonal mountain split + `MfaChallengeModal` |
| `/verify-otp` | Email OTP Verification | Supports `?mode=signup` (`verifySignupOtp` + 60s resend timer) and Forgot Password OTP |
| `/forgot-password` & `/reset-password` | Recovery flow | Uses server `HttpOnly` `ghoomi_reset_grant` cookie |
| `/oauth/complete` | Google OAuth popup relay | Posts `{ type: 'GHOOMI_GOOGLE_AUTH', success, message }` to `window.opener` |
| `/dashboard` | Protected User Dashboard (`Dashboard.tsx` + `DashboardSections.tsx`) | Enforces session via `authApi.me()`, live trips/bookings/notifications/packages, redirects non-`USER` roles cleanly |
| `/destinations` & `/destinations/[slug]` | Destinations & Places Explorer | Public catalog search/filter/sort/pagination, place categories, and "Add to Trip Itinerary" integration |
| `/trips` & `/trips/[id]` | Protected Trips, Itinerary & Budget Hub | Custom trip + `/providers/manual-starter`, day-by-day reorderable stops, integer-paise budget engine & version lock (`409`) |
| `/safety` | Public Safety Directory & Personal SOS Contacts | Filterable national helplines (`GET /safety/resources`) + authenticated `/users/emergency-contacts` CRUD |
| `/profile` | Profile, Saved Travellers & Security Hub | Optional phone, verified email change challenge, phone OTP, `SavedTravellers` CRUD, and full TOTP MFA setup/recovery/disable |
| `/bookings`, `/reviews`, `/contact` | Core booking/review/support pages | Built inside `GhoomiAppShell` + `ToastProvider`; `/contact` also renders authenticated inquiry history (`/contact/my`) |
| `/admin` | Protected Admin Governance Console | Restricted to `role === 'ADMIN'` + `middleware.ts` gate; manages Users, Inquiries, Providers, and IP/UA Audit Logs |

---

## 3. Authentication Components & Design Invariants

- **Variation 3 – Soft Curve Slant Login Card (`globals.css`, `login-form.tsx`):**
  - `.ghoomi-login-glass::before` renders the frosted slanted glass card (`skewX(-5deg)` `md`, `skewX(-8deg)` `lg`, `0deg` mobile) while keeping all text, icons, inputs, and buttons straight.
  - Uses `sizeVariant="large"` in `auth-field.tsx` and `form-parts.tsx`.
  - Keep `BrandPanel` overlay `pointer-events-none select-none` and all DOM queries scoped via `formRef.current?.querySelector(...)`.
- **OTP Modals (`src/components/auth/email-login-modal.tsx`):**
  - Parameterized `OtpLoginModal` exports both `EmailLoginModal` and `MobileLoginModal` (`Continue with Email` & `Continue with Mobile OTP` via `EmailButton` / `MobileButton`).
  - Handles 60s resend countdown, 6-digit numeric validation, clear error states (including `503` when MSG91 is unconfigured), `authApi.me()` verification, and `getPostLoginRoute(role)`.
- **Google OAuth Hook (`src/components/auth/use-google-auth.ts`):**
  - Initiates popup Google OAuth (`mode: 'popup'`) and listens strictly to `window.location.origin` + `event.source === popup`.
  - Automatically falls back to `authApi.startGoogleAuth()` full-page redirect if browser blocks popups; `?oauth=success|error` in `LoginForm` handles redirect completion cleanly.
- **API Client (`src/services/auth-api.ts` & `ghoomi-api.ts`):**
  - Always sends `credentials: 'include'` and forwards `XSRF-TOKEN` cookie in `X-XSRF-TOKEN` header. Never store tokens in `localStorage`.
  - `authApi.me()` deduplicates concurrent burst requests via an in-flight promise + 2-second memory TTL cache (`invalidateSessionCache()` on login/OTP/MFA/logout).
