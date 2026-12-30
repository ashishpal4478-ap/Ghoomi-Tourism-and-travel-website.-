# GHOOMI — Pathak Frontend & Node Backend Integration Report

**Date:** 2026-12-29  
**Current Branch:** `fix/disable-index-sync-on-boot` (`HEAD`: `c82470a`, pre-existing uncommitted work preserved; zero commits/pushes made)  
**Integrated Team Reference:** `origin/frontend/user-dashboard` (Devendra Pathak commits `7e58f74` & `b5269d9`) vs Consolidated Node Backend (`integration/rehan-backend` `ab7ffa9` -> `c82470a`)

---

## Executive Readiness Decision

**Ready for selective team integration — YES (with clear external credential gates noted).**  
Pathak's frontend commits (`7e58f74`, `b5269d9`) were branched from an earlier snapshot (`0f9e1505`) before the Phase 3–6 modularization and security/OTP fixes, so merging his branch wholesale would have deleted `backend-node/src/{controllers,services,validators,models}` and Phase 6 pages (`/destinations`, `/trips`, `/safety`, `/admin`). Instead, Pathak's genuine frontend enhancements (`CompleteProfileModal`, `AuthGuard`, `auth-navigation.ts`, `auth-session.ts`, `profile/layout.tsx`, `dashboard/preview/page.tsx`, `.ghoomi-signup-glass`, and booking profile-completion guard) were selectively integrated into the consolidated codebase, and all API contract gaps (notably backend `username` profile updates and cache invalidation) were fixed and verified with automated tests and `next build`.

---

## 1. Pathak's Frontend Features Inspected (`7e58f74` & `b5269d9`)

- **Authentication & Guards:** `auth-guard.tsx`, `auth-navigation.ts`, `auth-session.ts`, `profile/layout.tsx`, `login-form.tsx`, `signup-form.tsx`, `email-login-modal.tsx`, `use-google-auth.ts`, `validation.ts`.
- **Profile Completion & Bookings:** `complete-profile-modal.tsx`, `ghoomi-api.ts` (`completeProfile`), `bookings/page.tsx` (booking gate for incomplete accounts such as Google OAuth sign-ins lacking `username` or `phone`).
- **UI & Shell:** `globals.css` (`.ghoomi-signup-glass`), `brand-panel.tsx` (`/images/ghoomi-landscape.png`), `Dashboard.tsx` (logout state reset & `LOGOUT_REDIRECT`), `app-shell.tsx` / `Layout/AppShell.tsx`, `dashboard/preview/page.tsx`.
- **Phase 6 Consolidated Features Preserved:** `/destinations`, `/destinations/[slug]`, `/trips`, `/trips/[id]`, `/safety`, `/admin`, `MfaChallengeModal`, `SecurityAndMfaSection`, `SavedTravellersSection`, `/contact/my`, and `/verify-otp?mode=signup`.

---

## 2. Branch & Commit Information

- **Checked-out HEAD:** `c82470a` (`fix: make MongoDB index sync opt-in`, sets `SYNC_INDEXES_ON_BOOT=false` in `backend-node/src/config/{db,env}.js`)
- **Consolidated Base:** `ab7ffa9` (`feat: consolidate full Ghoomi project integration`)
- **Pathak Branch (`origin/frontend/user-dashboard`):**
  - `b5269d9` — `feat: enhance authentication flows, profile completion and protected routes` (14 files)
  - `7e58f74` — `fix: improve GHOOMI authentication UI and background image loading` (4 files)
- **Merge Base (`consolidation/node-mongodb-migration` vs `origin/frontend/user-dashboard`):** `0f9e1505`

---

## 3. Frontend/Backend API Mismatches Found & Resolved

1. **Username Profile Update (`B`) — Backend Rejected/Stripped `username`:**
   - **Mismatch:** Pathak's `CompleteProfileModal` and `ghoomiApi.completeProfile()` send `{ username }` to `PUT /api/v1/users/profile` and verify `user.username === payload.username`. Previously `updateProfileSchema` (`backend-node/src/validators/userValidators.js`) did not accept `username`, and `userController.js` `updateProfile` neither checked uniqueness nor persisted `username`.
   - **Fix:** Added `username: usernameSchema.optional()` to `updateProfileSchema` and implemented case-insensitive uniqueness check + persistence + `409 USERNAME_TAKEN` duplicate handling in `userController.js`. Also added an editable `Username` input on `frontend/src/app/profile/page.tsx`.
2. **Profile Completion Session Cache Staleness:**
   - **Mismatch:** `auth-api.ts` caches `/auth/me` for 2s to deduplicate bursts; Pathak's `completeProfile()` called `authApi.me()` without bypassing cache, risking stale pre-update user objects.
   - **Fix:** Wired `invalidateSessionCache()` in `ghoomiApi.updateProfile` and used `authApi.me({ bypassCache: true })` in `completeProfile`, `AuthGuard`, `resolveAuthDestination`, and `BookingsPage`.
3. **Signup OTP Regression on `b5269d9` (`A`):**
   - **Mismatch:** Pathak's `b5269d9` branch pre-dated `requiresVerification: true` + `/verify-otp?mode=signup` and would have reverted OTP signup activation.
   - **Fix:** Preserved `SignupForm`'s `requiresVerification` -> `/verify-otp?mode=signup` flow and `/signup/verify-otp` + `/signup/resend-otp`, while integrating Pathak's `.ghoomi-signup-glass` card, `useGoogleAuth` hook, and `EmailLoginModal` (+ `MfaChallengeModal`).
4. **Google OAuth Popup vs COOP Same-Tab Flow (`C`):**
   - **Mismatch:** Pathak's `b5269d9` `use-google-auth.ts` used `window.open` + `popup.closed` polling without passing `mode: 'popup'` and emitted `"Google sign-in was cancelled."` when COOP severed the window reference.
   - **Fix:** Kept COOP-safe `authApi.startGoogleAuth()` redirect flow as default in `use-google-auth.ts` (shared by both `LoginForm` and `SignupForm`), kept `backend-node` supporting both `mode: 'redirect'` and `mode: 'popup'`, and preserved `/oauth/complete` `GHOOMI_GOOGLE_AUTH` postMessage + `/login?oauth=...` fallback.
5. **Missing `mobileError` Helper & Asset Verification:**
   - **Mismatch:** `complete-profile-modal.tsx` imported `mobileError` from `validation.ts`. Meanwhile `brand-panel.tsx` was verified to already reference existing asset `/images/ghoomi-landscape.png`.
   - **Fix:** Exported `mobileError` in `frontend/src/components/auth/validation.ts`.
6. **Stale Hardcoded Future Date in `api.test.js`:**
   - **Fix:** Replaced hardcoded `'2026-12-25'` (now in the past relative to `2026-12-29`) with dynamic future date `Date.now() + 14 days`.

---

## 4. Feature Classification Matrix

| Feature | Classification | Notes / Evidence |
|---|---|---|
| Email & Username Password Login | **PASS** | `POST /auth/login` multi-identifier, bcrypt + constant-time dummy compare, verified in tests |
| Signup Email OTP (`requiresVerification`) | **PASS** | Inactive `PENDING_EMAIL` creation, SMTP rollback, 60s resend cooldown, `/verify-otp?mode=signup` verified |
| Forgot Password OTP Lifecycle | **PASS** | `HttpOnly` `ghoomi_reset_grant`, `tokenVersion` invalidation on reset verified |
| Passwordless Email Login Modal | **PASS** | `EmailLoginModal` in `LoginForm` & `SignupForm`, `mfaRequired` -> `MfaChallengeModal` |
| Profile & Username Completion (`CompleteProfileModal`) | **PASS** | `PUT /users/profile` + `409 USERNAME_TAKEN` + `/bookings` completion guard + `/profile` edit |
| TOTP MFA Enrollment, Challenge & Recovery | **PASS** | `LoginForm`, `EmailLoginModal`, `OAuth` `?oauth=mfa_required`, `MfaChallengeModal`, `/profile` security |
| Protected Routes, `AuthGuard`, RBAC & Logout | **PASS** | `middleware.ts`, `AuthGuard` (`/profile/layout.tsx`), `Dashboard`, `AppShell` (`LOGOUT_REDIRECT`), `PARTNER_APPLICANT`/`ADMIN` |
| Bookings, Packages, Destinations, Trips, Safety, Contact, Admin | **PASS** | Full Phase 3–6 backend + frontend routes built; booking ownership & past-date guards verified |
| Google OAuth2 Redirect & `/oauth/complete` Relay | **PARTIAL** | All backend/frontend contracts + mocked HTTP OAuth & `next start` verified; **live Google Consent Screen browser click-through still required** (`P2-05`) |
| Mobile Number Login (`MOBILE_LOGIN_ENABLED=false`) | **BLOCKED** | Intentionally disabled (`403 MOBILE_LOGIN_DISABLED`); frontend handles disabled/error cleanly; blocked on `MSG91_AUTH_KEY` + DLT `MSG91_TEMPLATE_ID` |
| Payment Gateway Execution (`POST /payments`) | **BLOCKED** | Intentionally returns `503`; requires merchant gateway integration |

---

## 5. Files Modified & Created (During Integration)

### Modified
- `backend-node/src/validators/userValidators.js` — Added `username: usernameSchema.optional()` to `updateProfileSchema`.
- `backend-node/src/controllers/userController.js` — Added normalized `username` update, case-insensitive uniqueness check, and `409 USERNAME_TAKEN` handling.
- `backend-node/tests/api.test.js` — Dynamic future `travelDate` for booking regression test.
- `frontend/src/components/auth/validation.ts` — Added `mobileError` validator.
- `frontend/src/components/auth/signup-form.tsx` — Integrated `.ghoomi-signup-glass`, `useGoogleAuth`, `EmailLoginModal`, and `MfaChallengeModal` while preserving signup OTP flow.
- `frontend/src/app/globals.css` — Added `.ghoomi-signup-glass` transitions/reduced-motion rules.
- `frontend/src/services/ghoomi-api.ts` — Added `username` in `ProfileUpdateInput`, `ProfileCompletionInput`, `completeProfile()`, and `invalidateSessionCache()`.
- `frontend/src/types/ghoomi.ts` — Exported `ProfileCompletionInput`.
- `frontend/src/app/bookings/page.tsx` — Added submission lock, `isProfileComplete()` check, and `CompleteProfileModal` gate.
- `frontend/src/app/profile/page.tsx` — Added editable `username` field and session cache invalidation on save.
- `frontend/src/components/dashboard/Dashboard.tsx` & `frontend/src/components/layout/AppShell.tsx` — Cleared private dashboard state cleanly and aligned `LOGOUT_REDIRECT = '/'`.
- `docs/development/BACKEND_GUIDE.md`, `docs/development/FRONTEND_GUIDE.md`, `docs/tracking/CURRENT_STATUS.md`, `docs/tracking/CHANGELOG.md` — Documented updated contracts and test verification.

### Created
- `frontend/src/lib/auth-navigation.ts` — Role destination & `isProfileComplete` / `getMissingProfileFields`.
- `frontend/src/lib/auth-session.ts` — Single-flight `signOut()` + `LOGOUT_REDIRECT`.
- `frontend/src/components/auth/auth-guard.tsx` — Client session + role guard component.
- `frontend/src/components/auth/complete-profile-modal.tsx` — Accessible profile completion modal.
- `frontend/src/app/profile/layout.tsx` — Wraps `/profile` in `AuthGuard`.
- `frontend/src/app/dashboard/preview/page.tsx` — Development-only preview (`404` in production).
- `backend-node/tests/pathak-integration.test.js` — Automated integration tests for Pathak modules, `PUT /users/profile` username updates (`409` dup / `200`), signup OTP, OAuth popup redirect, MFA challenge, disabled mobile guard, and `PARTNER_APPLICANT` RBAC.
- `GHOOMI_PATHAK_INTEGRATION_REPORT.md` — This report.

*(Note: Pre-existing working-tree changes in `backend-node/src/{app,config/env,services/oauthService,utils/mailer}.js`, `backend-node/tests/{email-login,production-readiness,auth-otp-oauth-fixes}.test.js`, `frontend/src/app/oauth/complete/page.tsx`, `frontend/src/components/auth/{login-form,use-google-auth}.ts`, and `frontend/next-env.d.ts`, plus user untracked files `auth-debug.txt`, `a.out`, `backend-node/backup_index_sync_20261229_124542/`, `frontend/src/components/landing/use('ghoomi_db');.js` were preserved untouched.)*

---

## 6. Executed Checks & Test Results

- **Frontend TypeScript (`npm --prefix frontend run typecheck`):** **PASS** (`tsc --noEmit`, exit `0`).
- **Frontend ESLint:** Not configured (`frontend/package.json` has no `lint` script).
- **Frontend Production Build (`npm --prefix frontend run build`):** **PASS** (`next build --webpack`, exit `0`, **19** routes + `Proxy (Middleware)` built).
- **Backend Automated Tests (executed in two `--test-timeout=20000` batches across all 20 `backend-node/tests/*.test.js` files against local MongoDB `ghoomi_db` with `SYNC_INDEXES_ON_BOOT=false` and mocked SMTP/Google OAuth HTTP/SMS):**
  - Batch 1 (`api`, `signup-otp`, `oauth`, `auth-otp-oauth-fixes`, `email-login`, `mobile-otp`, `dashboard`, `username-identifier-auth`, `pathak-integration`): **80/80 PASS** (`0` failed, `0` skipped, `13.3s`).
  - Batch 2 (`unit`, `architecture-layers`, `db-hardening`, `catalog`, `trip`, `phase5`, `security`, `security-remediation`, `production-readiness`, `frontend-security-runtime`, `e2e-user-journeys`): **82/82 PASS** (`0` failed, `0` skipped, `11.5s`, including live `next start` security header/redirect tests).
  - **Total Backend Verification:** **162/162 PASS (`0` failed, `0` skipped)**. *(Note: Earlier monolithic `npm --prefix backend-node test` was canceled before `disconnectFromDatabase()` was added in `pathak-integration.test.js`.)*

---

## 7. Remaining Risks, External Credentials & Pathak Confirmation Items

1. **External Configuration Still Required:**
   - **Mobile Login (`MSG91`):** Populate `MSG91_AUTH_KEY` and DLT `MSG91_TEMPLATE_ID` in `backend-node/.env` before switching `MOBILE_LOGIN_ENABLED=true`.
   - **Live Google OAuth Browser E2E:** Run interactive browser Consent Screen verification (`:3000` <-> `:5000`) with authorized Google OAuth redirect URIs (`http://localhost:5000/api/v1/auth/oauth/google/callback` and JS origin `http://localhost:3000`).
   - **Production Deployment:** Configure `REDIS_URL` (`rate-limit-redis`), `SYNC_INDEXES_ON_BOOT=false` on Atlas (sync indexes via reviewed script before first prod rollout), HTTPS `COOKIE_SECURE=true`, and payment gateway credentials (`POST /payments` currently `503`).
2. **Items Requiring Pathak's Confirmation:**
   - Confirm whether `use-google-auth.ts` remaining on COOP-safe same-tab redirect (with `/oauth/complete` popup relay kept intact) matches his UX expectation vs testing popup under COOP headers.
   - Confirm `PARTNER_APPLICANT` / `ADMIN` login redirect target (`/profile`, with `/admin` link for `ADMIN`) and the updated `BookingsPage` `CompleteProfileModal` integration.
   - Confirm dev-only `/dashboard/preview` (`notFound()` in production) and `LOGOUT_REDIRECT = '/'` across `Dashboard` and `AppShell`.

---

## 8. Exact Commands to Run Locally

```bash
# 1. Install dependencies (if fresh environment)
npm --prefix backend-node install
npm --prefix frontend install

# 2. Configure local environment files (never commit .env / .env.local; keep SYNC_INDEXES_ON_BOOT=false)
Copy-Item backend-node/.env.example backend-node/.env
Copy-Item frontend/.env.example frontend/.env.local

# 3. Seed starter packages & destinations (idempotent / insert-only)
npm --prefix backend-node run seed:packages
npm --prefix backend-node run seed:destinations

# 4. Run Backend API (:5000) & Frontend (:3000) in separate terminals
npm --prefix backend-node run dev
npm --prefix frontend run dev

# 5. Run Verification Commands
npm --prefix frontend run typecheck
npm --prefix frontend run build
node --test --test-timeout=20000 backend-node/tests/unit.test.js backend-node/tests/architecture-layers.test.js backend-node/tests/db-hardening.test.js backend-node/tests/catalog.test.js backend-node/tests/trip.test.js backend-node/tests/phase5.test.js backend-node/tests/security.test.js backend-node/tests/security-remediation.test.js backend-node/tests/production-readiness.test.js backend-node/tests/frontend-security-runtime.test.js backend-node/tests/e2e-user-journeys.test.js
node --test --test-timeout=20000 backend-node/tests/api.test.js backend-node/tests/signup-otp.test.js backend-node/tests/oauth.test.js backend-node/tests/auth-otp-oauth-fixes.test.js backend-node/tests/email-login.test.js backend-node/tests/mobile-otp.test.js backend-node/tests/dashboard.test.js backend-node/tests/username-identifier-auth.test.js backend-node/tests/pathak-integration.test.js
```
