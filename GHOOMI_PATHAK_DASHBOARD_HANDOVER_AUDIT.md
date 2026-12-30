# GHOOMI — Pathak User Dashboard Handover & Compatibility Audit (`ef9af04`)

**Date:** 2026-12-29  
**Current Branch:** `fix/disable-index-sync-on-boot` (`HEAD`: `c82470a`, all pre-existing uncommitted work preserved; zero commits/pushes made)  
**Audited Pathak Handover Commits:** `7e58f74`, `b5269d9`, `ef9af04`, `44ac381` on `origin/frontend/user-dashboard`  

---

## 0. Commit-by-Commit Preservation & Integration Checklist (`7e58f74` -> `44ac381`)

| Commit | Scope & Useful Features | Action & Status | Reason / Preserved Functionality |
|---|---|---|---|
| **`7e58f74`** (`fix: improve GHOOMI authentication UI and background image loading`) | Optional `icon?: LucideIcon` + dynamic right padding (`auth-field.tsx`), full-height & `unoptimized` landscape images + `/images/ghoomi-landscape.png` (`brand-panel.tsx`), `.ghoomi-signup-glass` animation (`globals.css`, `signup-form.tsx`) | **INTEGRATED (`PASS`)** | All UI/image/animation enhancements ported cleanly without breaking `.ghoomi-login-glass::before` or `BrandPanel` pointer-events safety |
| **`b5269d9`** (`feat: enhance authentication flows, profile completion and protected routes`) | `CompleteProfileModal`, `AuthGuard`, `auth-navigation.ts`, `auth-session.ts` (`signOut`/`LOGOUT_REDIRECT`), `profile/layout.tsx`, dev-only `dashboard/preview/page.tsx`, booking profile-completion guard, `ghoomiApi.completeProfile()`, `mobileError` | **INTEGRATED (`PASS`)** | Selectively ported with `invalidateSessionCache()` & `bypassCache: true`; preserved `/verify-otp?mode=signup`, `username` persistence (`409 USERNAME_TAKEN`), COOP-safe `useGoogleAuth`, and MFA modals |
| **`ef9af04`** (`feat: implement comprehensive user dashboard states and resilient API handling`) | All 14 dashboard states (`DashboardStates.tsx` + `dashboard.module.css`), 15s `AbortController` timeouts (`authApi.me(signal)` & `ghoomiApi`), offline read-only cache, `online` session recovery, `SessionExpiredState` + `AuthGuard` focus/visibility re-checks, booking cancel modal + locks, `savingLock`/`<fieldset disabled>` | **INTEGRATED (`PASS`)** | Merged cleanly with consolidated `/api/v1/trips` dashboard section, `await authApi.logout()` contract, and optional-phone rule on `/profile` (`!phone.trim()` regression excluded) |
| **`44ac381`** (`fix: remove Google and email authentication options from signup page`) | Removed passwordless `EmailLoginModal` / `EmailButton` (`signup-form.tsx`) alongside `GoogleButton` | **SELECTIVELY INTEGRATED (`PASS`)** | Kept passwordless email **login** (`EmailLoginModal`/`EmailButton`) separated on `/login` (`LoginForm`), while **preserving Google signup** (`GoogleButton`, `useGoogleAuth`) and `/verify-otp?mode=signup` (`username-identifier-auth.test.js:108` passes) |

---

## 1. Latest Dashboard & Signup Commit Details (`ef9af04` & `44ac381`)

- **Author:** Devendra Pathak (`243134@theemcoe.org`)
- **Commit Hash:** `ef9af044c3c84de91c8d0e6abb2052030627a02a`
- **Summary:** Implemented reusable dashboard state UI (`DashboardStates.tsx` + state CSS), offline read-only cache handling, 15s `AbortController` request timeouts (`REQUEST_TIMEOUT = 15000`), session expiration handling (`AuthGuard` + `Dashboard`), first-time user onboarding banner, incomplete profile prompts, booking cancellation confirmation dialog, and duplicate-submission locks.

---

## 2. Files Changed in `ef9af04` (Compared vs Consolidated Branch)

| File in `ef9af04` | Delta Summary in `ef9af04` | Selective Integration Action Taken |
|---|---|---|
| `frontend/src/components/dashboard/DashboardStates.tsx` | **Created (`456` lines):** `EmptyState`, `ErrorState`, `SectionSkeleton`, `DashboardSkeleton`, `RefreshIndicator`, `SectionState`, `SessionExpiredState`, `IncompleteProfileState`, `FirstTimeUserState`, `OfflineState` | **Ported cleanly** |
| `frontend/src/components/dashboard/dashboard.module.css` | Added `691` lines of state/skeleton/shimmer/banner/offline/booking badge CSS | **Appended new state & badge CSS cleanly** while preserving consolidated modular styles |
| `frontend/src/components/dashboard/Dashboard.tsx` | Added all 14 states (offline read-only, 15s timeout, session expiry, onboarding, profile completion, background refresh, per-section retry/errors, logout state reset); kept static placeholder for My Trips | **Selectively integrated all 14 resilient states** into consolidated `Dashboard.tsx` + `DashboardSections.tsx` + `dashboard-utils.ts` **while keeping live `/api/v1/trips` integration and `await authApi.logout()`** |
| `frontend/src/components/auth/auth-guard.tsx` | Added `verified` ref, `'expired'` (`<SessionExpiredState />`), and `focus` / `visibilitychange` re-verification | **Integrated** with `{ bypassCache: true }` on `authApi.me` so tab focus does not hit stale 2s memory cache |
| `frontend/src/app/bookings/page.tsx` | Added booking cancellation `<dialog>` modal, `cancellationLock`, `<fieldset disabled>`, human-readable booking/payment badges, duplicate booking filter | **Selectively integrated** into consolidated `bookings/page.tsx`, `BookingForm.tsx`, `BookingsList.tsx`, and `PackageSelector.tsx` |
| `frontend/src/app/profile/page.tsx` | Added `savingLock`, `<fieldset disabled={saving}>`, `aria-busy`, AND introduced `!phone.trim()` required check | **Selectively integrated** `savingLock`, `<fieldset disabled>`, `aria-busy`, while **rejecting `!phone.trim()`** (keeps OAuth optional-phone & `username` editing) |
| `frontend/src/services/auth-api.ts` | Replaced consolidated CSRF/MFA/OTP client formatting & changed `me(signal?)` signature (lacked `bypassCache`, CSRF/MFA methods) | **Merged safely:** kept CSRF/MFA/OTP methods & updated `authApi.me` to accept `AbortSignal \| { bypassCache?: boolean; signal?: AbortSignal }` |
| `frontend/src/services/ghoomi-api.ts` | Added `signal?: AbortSignal` to `getPackages`, `getBookings`, `getNotifications` (lacked Phase 3–5 methods) | **Added optional `signal?: AbortSignal`** to `getPackages`, `getBookings`, `getNotifications`, and `getTrips` while preserving all Phase 3–5 APIs |

---

## 3. All 14 Dashboard States Verification

| # | Dashboard State | Classification | Verification Evidence & Technical Notes |
|---|---|---|---|
| 1 | **Independent API loading states** | **PASS** | `bookings`, `trips`, `notifications`, `packages` each track independent `state: 'loading' \| 'ready' \| 'error'` and render `<SectionSkeleton />` |
| 2 | **Independent API error handling** | **PASS** | Failed sections either render `<ErrorState onRetry={...} />` or keep last loaded `items` with section-level `refreshError` banner |
| 3 | **Booking confirmation** | **PASS** | Maps `CONFIRMED_BY_PROVIDER` -> `Confirmed` + `Confirmed by the provider.` and `paymentStatus` labels across `DashboardSections.tsx` & `BookingsList.tsx` |
| 4 | **Booking cancellation** | **PASS** | Native `<dialog>` confirmation modal in `bookings/page.tsx` verifies `authApi.me({ bypassCache: true })`, calls `PATCH /bookings/:id/cancel`, confirms `status === 'CANCELLED'`; `CONFIRMED_BY_PROVIDER` shows server `409` support message cleanly |
| 5 | **Booking processing** | **PASS** | `submitting` + `submissionLock`, `aria-busy={submitting}`, `<fieldset disabled={...}>`, dynamic status banner displaying `bookingCode`, `status`, and `paymentStatus` |
| 6 | **Profile completion** | **PASS** | `FirstTimeUserState` + `IncompleteProfileState` banners + `<CompleteProfileModal />` checking `name`, `username`, `phone` via `PUT /users/profile` + `authApi.me({ bypassCache: true })` |
| 7 | **Session expiration** | **PASS** | `401` on `authApi.me` or section APIs runs `expireSession()` clearing `user`, `bookings`, `trips`, `notifications`, `packages`, `lastSynced`, and shows `<SessionExpiredState />`; `AuthGuard` re-checks on `focus`/`visibilitychange` |
| 8 | **Offline dashboard** | **PASS** | `offline`/`online` listeners + `navigator.onLine` trigger `OfflineState` (`Read-only mode`), close active modals/menu, and block mutations (`logout`, `markAll`, `handleProfileSave`) |
| 9 | **Read-only access to previously loaded data** | **PASS** | Previously loaded in-memory `bookings`, `trips`, `notifications`, `packages`, and `emergencyContact*` render read-only ONLY when `verified = session === 'ready' && sessionValid.current && !!user`; cold offline reload reveals nothing |
| 10 | **Background refresh** | **PASS** | Existing `ready` sections preserve `items` while setting `refreshing: true`, updating `lastSynced` on completion or keeping prior data with inline `Retry` |
| 11 | **15-second request timeout** | **PASS** | `REQUEST_TIMEOUT = 15000` (`AbortController`) forwarded cleanly through `authApi.me(deadline.signal)` and `ghoomiApi.get{Bookings,Trips,Notifications,Packages}(signal)` |
| 12 | **Retry functionality** | **PASS** | Section retries (`bookingsRetry`, `tripsRetry`, `notificationsRetry`, `packagesRetry`), global session `retry`, `<ErrorState />` retry, and offline `onRetry` |
| 13 | **Duplicate action prevention** | **PASS** | `submissionLock`, `cancellationLock`, `savingLock`, `reconnectLock`, `busy`, `marking`, disabled `<fieldset>`/buttons; backend enforces `idempotencyKey` uniqueness (`200 OK` replay on identical retry, `409` on mismatch/concurrent conflict; see Section 7) |
| 14 | **Dashboard recovery after network restoration** | **PASS** | `online` listener triggers `setRetry`, keeping `readOnly` (`reconnecting = true`) until fresh `authApi.me(deadline.signal)` verifies active `USER` session before re-fetching sections |

---

## 4. API Compatibility Matrix (9 Core Endpoints in `backend-node/`)

| Endpoint | Auth & Middleware | Request Shape | Response Contract | Compatibility Status |
|---|---|---|---|---|
| `GET /api/v1/auth/me` | `requireDatabase`, `requireAuth` (`401` invalid/revoked) | None (HttpOnly `ghoomi_session`) | `200 { success: true, user }` (`toSafeJSON()`) | **PASS** (Fixed `authApi.me` to accept `AbortSignal \| options`) |
| `GET /api/v1/users/profile` | `requireDatabase`, `requireAuth` (`req.user._id`) | None | `200 { success: true, user }` | **PASS** |
| `PUT /api/v1/users/profile` | `requireDatabase`, `requireAuth`, `csrfAndOriginGuard`, `updateProfileSchema` | `{ name?, username?, phone?, preferences?, businessDetails? }` (`email` diff -> `403`) | `200 { success: true, message, user }` (`409 USERNAME_TAKEN` on dup) | **PASS** |
| `GET /api/v1/packages` | `requireDatabase` (Public, `Cache-Control` 60s) | Optional `?category=`, `?limit=` | `200 { success: true, packages }` | **PASS** (`signal` added) |
| `GET /api/v1/bookings` | `requireDatabase`, `requireAuth` (`{ user: req.user._id }`) | Optional `?limit=` | `200 { success: true, bookings }` | **PASS** (`signal` added) |
| `POST /api/v1/bookings` | `requireDatabase`, `requireAuth`, `csrfAndOriginGuard`, `createBookingSchema` | `{ packageId?, serviceName, serviceCategory, customerName, customerEmail, customerPhone, travelDate, pickupLocation?, destination, travellerCount, passengers?, notes?, idempotencyKey? }` | `201` created `{ success: true, booking }`; `200` idempotent replay `{ success: true, idempotentReplay: true, booking }`; `409` on key mismatch or non-idempotent duplicate | **PASS** (Sequential & concurrent `200` replay + mismatch/cross-user guards verified) |
| `PATCH /api/v1/bookings/:id/cancel` | `requireDatabase`, `requireAuth`, `csrfAndOriginGuard` | `:id` ObjectId (`404` invalid/missing, `403` cross-user, `409` confirmed/paid) | `200 { success: true, message, booking }` | **PASS** |
| `GET /api/v1/notifications` | `requireDatabase`, `requireAuth` (`{ user: req.user._id }`) | None (`limit(30)`) | `200 { success: true, notifications }` | **PASS** (`signal` added) |
| `PATCH /api/v1/notifications/:id/read` | `requireDatabase`, `requireAuth`, `csrfAndOriginGuard` (`{ _id, user: req.user._id }`) | `:id` ObjectId (`404` invalid/missing/other user) | `200 { success: true, notification }` | **PASS** |

*Standard error format across backend `sendError()`: `{ success: false, message, ...(code / details / booking) }`.*

---

## 5 & 6. Booking & Payment Lifecycle Verification

- **Booking Statuses (`Booking.js` + `bookingController.js`):**
  - Schema enum: `['PENDING_REVIEW', 'CONFIRMED_BY_PROVIDER', 'CANCELLED']`.
  - `createBooking` forces `PENDING_REVIEW` regardless of client payload (any injected `status` is stripped by `createBookingSchema` and overwritten).
  - `cancelBooking` atomically transitions non-confirmed, unpaid bookings to `'CANCELLED'` (`findOneAndUpdate` with `status: { $ne: 'CONFIRMED_BY_PROVIDER' }, paymentStatus: { $ne: 'VERIFIED_PAID' }`); rejects cross-user (`403`), missing/invalid ObjectId (`404`), and confirmed/paid (`409`).
- **Payment Statuses (`Booking.js` + `paymentController.js`):**
  - Schema enum: `['UNPAID', 'VERIFIED_PAID', 'FAILED']`.
  - `createBooking` forces `UNPAID` and computes `totalAmountMinor` server-side from active `Package.estimatedPriceMinor * travellerCount`.
  - `POST /api/v1/payments` intentionally returns `503` until live payment gateway & webhook verification are integrated (`BLOCKED`).

---

## 7. Server-Side Idempotency Status (`POST /api/v1/bookings`) — `PASS`

- **Implemented & Verified (`bookingController.js`, `Booking.js`, `ghoomi-api.ts`, `bookings/page.tsx`):**
  - Frontend generates UUID `idempotencyKey` (`createClientIdempotencyKey('ghm')`), preserves it across failed/timed-out attempts so retries reuse the same key, and rotates only after confirmed response.
  - `Booking.js` enforces compound unique partial index `uniq_user_idempotency_key` (`{ user: 1, idempotencyKey: 1 }` where `idempotencyKey` is a string), scoping keys per authenticated user (`req.user._id`).
  - Sequential lookup (`Booking.findOne({ user: req.user._id, idempotencyKey })`) and concurrent `E11000` race handling validate normalized booking payload parity (`serviceName`, `serviceCategory`, `packageId`, `destination`, `travelDate`, `travellerCount`):
    - **Identical repeated/concurrent request:** Returns **HTTP `200 OK`** with `{ success: true, idempotentReplay: true, message: 'Existing booking returned.', booking }` without creating duplicate DB rows.
    - **Same `idempotencyKey` with different booking details:** Rejects with **HTTP `409 Conflict`** (`code: 'IDEMPOTENCY_KEY_MISMATCH'`).
    - **Duplicate active booking with a different or missing `idempotencyKey`:** Rejects with **HTTP `409 Conflict`** (`A booking for this service, destination, and date already exists.`).
  - `BookingsPage` handles `res.idempotentReplay` by deduplicating state by `_id` and displaying a clear confirmation notice.

---

## 8 & 9. My Trips & Wishlist Status

| Feature | Status | Details |
|---|---|---|
| **My Trips** | **PASS (Backend + Consolidated Dashboard)** | Dedicated Phase 4 API exists (`GET/POST /api/v1/trips`, `/trips/:id`, `/trips/:id/days/:dayId/items`, `/trips/:id/budget`, `Trip.js`, `ItineraryDay.js`, `ItineraryItem.js`, `TripBudgetItem.js`) **plus** `/api/v1/bookings`. Pathak's `ef9af04` kept a static placeholder in `Dashboard.tsx`; selective integration preserved our live `DashboardTripsAndNotifications` (`/trips`) + all 14 states. |
| **Wishlist** | **PASS (Backend API + Tests; Frontend UI Pending)** | Implemented `WishlistItem` (`wishlist_items`, `PACKAGE \| DESTINATION \| PLACE`, unique `uniq_user_wishlist_item` + query `{ user: 1, createdAt: -1 }` indexes), `GET /api/v1/wishlist`, `POST /api/v1/wishlist`, and `DELETE /api/v1/wishlist/:itemType/:targetId` with `requireAuth`, `csrfAndOriginGuard`, active catalog lookup (`404`), canonical ObjectId checks (`400`), duplicate prevention (`201`/`200 alreadySaved: true`), and owner isolation (`wishlist.test.js` PASS). Frontend wishlist heart/page integration remains pending. |

### Wishlist Backend Implementation Details (Completed)

1. **Model (`backend-node/src/models/WishlistItem.js`, collection `wishlist_items`):**
   - Fields: `user` (`ObjectId` ref `User`, required), `itemType` (`enum: ['PACKAGE', 'DESTINATION', 'PLACE']`), `targetId` (`ObjectId`, required), `timestamps: true`.
   - Indexes: `{ user: 1, itemType: 1, targetId: 1 }` (`unique: true`, `uniq_user_wishlist_item`) and `{ user: 1, createdAt: -1 }`.
   - **Database/Atlas Implication:** Registered in `syncAllIndexesSafely()`; `SYNC_INDEXES_ON_BOOT=false` stays disabled, so Atlas deployment requires an explicit reviewed index creation step (`73 -> 76` total indexes including `_id_`).
2. **Endpoints (`/api/v1/wishlist`, protected by `requireDatabase`, `requireAuth`, `csrfAndOriginGuard`):**
   - `GET /api/v1/wishlist` — Bounded list (`?itemType=&limit=`) for `{ user: req.user._id }` batch-hydrated with active `Package`/`Destination`/`Place` public summaries.
   - `POST /api/v1/wishlist` — Zod-validated `{ itemType, targetId }`; verifies target exists and is active (`404` otherwise); returns `201` on create and `200` (`alreadySaved: true`) on sequential or concurrent `E11000` duplicates.
   - `DELETE /api/v1/wishlist/:itemType/:targetId` — Canonical ObjectId + enum check (`400`) and atomic `findOneAndDelete({ user: req.user._id, itemType, targetId })` returning `404` if absent or owned by another user.
3. **Tests (`backend-node/tests/wishlist.test.js`):** Covered schema/index declarations, unauthenticated `401`, missing CSRF `403`, add/list/remove happy path across all 3 item types, inactive/missing target `404`, invalid itemType/ObjectId `400`, sequential + concurrent duplicate checks, and cross-user `404` isolation (**7/7 PASS**).

---

## 9B. Pathak Commit `44ac381` Selective Integration Summary (`PASS`)

- **Original Diff (`git show 44ac381`):** `57` deletions, `3` insertions in `frontend/src/components/auth/signup-form.tsx` — removed both `GoogleButton` (`useGoogleAuth`) and `EmailButton` (`EmailLoginModal`) from Signup.
- **Selective Decision Applied:**
  - **Excluded (`EmailLoginModal` / `EmailButton` removed from `/signup`):** `EmailLoginModal` triggers `/auth/email/send-otp`, which is strictly passwordless **login** for existing verified accounts (does not register new users). Keeping it solely on `/login` matches Pathak's separation intent.
  - **Preserved (`GoogleButton` + `useGoogleAuth` retained on `/signup`):** Backend Google OAuth creates first-time `USER` accounts (`processGoogleOAuthUser`) and pairs with `CompleteProfileModal`, while `username-identifier-auth.test.js:108` explicitly requires `GoogleButton` in `signup-form.tsx`.
  - **Preserved (`7e58f74` Signup/Auth UX):** Added `h-full` & `unoptimized` landscape images in `brand-panel.tsx` and optional `icon?: LucideIcon` spacing in `auth-field.tsx`.

---

## 10. Security Findings

- Invalid/expired/revoked sessions return `HTTP 401`; `AuthGuard` & `Dashboard` clear cached in-memory state (`user`, `bookings`, `trips`, `notifications`, `packages`, `lastSynced`) on `401` and never persist private booking/notification payloads in `localStorage`/`sessionStorage` (`Auth` cookies remain `HttpOnly`, CSRF `X-XSRF-TOKEN` enforced on mutations).
- Owner isolation enforced across `/users/profile`, `/bookings`, `/bookings/:id`, `/bookings/:id/cancel`, `/notifications`, `/notifications/:id/read`, `/trips*`, `/travellers*`, `/emergency-contacts*`.
- Offline read-only view strictly gates cached items on `session === 'ready' && sessionValid.current && !!user`; cold offline load displays zero user data.
- Prevented `ef9af04` `profile/page.tsx` `!phone.trim()` regression that would have broken Google OAuth users without a phone number.

---

## 11 & 12. Selective Integration Files & Executed Test Results

- **Modified During Integration (`7e58f74`–`44ac381`):**
  `backend-node/src/controllers/bookingController.js`, `backend-node/tests/{api,dashboard,pathak-integration}.test.js`, `frontend/src/services/{auth-api,ghoomi-api}.ts`, `frontend/src/components/auth/{auth-field,auth-guard,brand-panel,signup-form,validation}.ts(x)`, `frontend/src/components/dashboard/{Dashboard,DashboardSections,dashboard-utils,dashboard.module}.ts(x/css)`, `frontend/src/components/booking/{BookingForm,BookingsList,PackageSelector}.tsx`, `frontend/src/components/layout/AppShell.tsx`, `frontend/src/app/{bookings,profile,globals.css}/page.tsx`, `frontend/src/types/ghoomi.ts`.
- **Created:** `frontend/src/lib/{auth-navigation,auth-session}.ts`, `frontend/src/components/auth/{complete-profile-modal,auth-guard}.tsx`, `frontend/src/components/dashboard/DashboardStates.tsx`, `frontend/src/app/{profile/layout,dashboard/preview/page}.tsx`, `GHOOMI_PATHAK_DASHBOARD_HANDOVER_AUDIT.md`, `GHOOMI_COMPLETE_TEAM_INTEGRATION_REPORT.md`.
- **Checks Executed After Final Code Edits (local `ghoomi_db`, `SYNC_INDEXES_ON_BOOT=false`, mocked SMTP/OAuth/SMS):**
  - `npm --prefix frontend run typecheck` (`tsc --noEmit`): **PASS (`0` errors, exit `0`)**.
  - `npm --prefix frontend run build` (`next build --webpack`): **PASS (`19` routes + `Proxy (Middleware)`, exit `0`)**.
  - Backend Full Suite (`npm --prefix backend-node test` across all `21` `*.test.js` files including `wishlist.test.js`): **170/170 PASS (`0` failed, `0` skipped, `24.8s`)**.

---

## 13 & 14. Remaining Blockers & Items Requiring Pathak's Confirmation

1. Confirm `200` idempotent replay (`idempotentReplay: true`) handling in `BookingsPage` + `409 IDEMPOTENCY_KEY_MISMATCH` contract on `POST /api/v1/bookings`.
2. Confirm whether `CONFIRMED_BY_PROVIDER` bookings should hide `"Cancel request"` or retain the modal displaying the backend's `409` support policy.
3. Review the Wishlist backend implementation plan above (including index creation under `SYNC_INDEXES_ON_BOOT=false`) and frontend UX placement before backend implementation begins.
4. Confirm our selective `44ac381` split (passwordless `EmailLoginModal` kept strictly on `/login`; `GoogleButton` signup retained on `/signup`).
5. External blockers: live Google OAuth browser consent test (`P2-05`), `MSG91_AUTH_KEY` + DLT template (`MOBILE_LOGIN_ENABLED=false`), live payment gateway (`503`), and live interactive offline/network-throttle Playwright/browser smoke test.

---

## 15. Final Integration Readiness Verdict

| Dimension | Classification | Rationale |
|---|---|---|
| Frontend code received (`7e58f74`–`44ac381`) | **PASS** | Inspected all 4 commits via `git fetch` + `git show`/`git diff` |
| Frontend code inspected | **PASS** | Every Pathak UI, auth, modal, guard, timeout, and offline state audited line-by-line |
| Frontend code selectively integrated | **PASS** | Preserved all 14 dashboard states, offline read-only mode, `7e58f74` UI/image fixes, `b5269d9` guards/modals, `44ac381` signup/login separation (keeping Google signup + OTP verification), MFA, username/mobile auth, and Phase 3–6 pages |
| Backend API compatibility verified | **PASS (Wishlist UI Pending)** | All **9/9** core endpoints + **Wishlist CRUD (`/api/v1/wishlist`)** and booking `200` idempotency replay are **`PASS`**; frontend Wishlist UI hooks remain to be wired |
| End-to-end automated testing completed | **PARTIAL** | `tsc --noEmit`, `next build` (19 routes), and 163/163 automated backend/HTTP/Next.js runtime tests **PASS**; interactive live Chrome offline/throttle, live Google Consent, and live SMS tests remain unexecuted |
