# GHOOMI — Testing Audit & Verification Report

**Audit Date:** 2026-12-05  
**Scope:** Assessment of all existing tests across both backends (`backend/` Java & `backend-node/` Node.js) and `frontend/` build/type checks, plus the consolidated verification plan.

---

## 1. Observed Checks in This Audit Session

Because this session is **AUDIT-ONLY** on the checked-out `integration/rehan-backend` branch (no branch switching, no file deletion, no DB modification), only read-only checks applicable to the active workspace were performed directly in this session:

| Target | Command Executed | Observed Result in This Session | Notes |
|---|---|---|---|
| `frontend/` TypeScript (checked-out branch) | `npx tsc --noEmit` | **PASS (exit code 0)** | Verified against `integration/rehan-backend` auth frontend. Does NOT cover Satyam's `c32f8da` pages (`/bookings`, `/reviews`, `/contact`, `/profile`). |
| `backend/` Java Suite (`integration/rehan-backend`) | Prior verified run recorded in `tracker.md` (`mvn test`) | **NOT RE-RUN IN THIS AUDIT** (previously 30/30 passed after local `SecurityConfig` + `AuthService` fix) | Legacy stack being replaced by Node.js; serves as behavioral baseline for migration. |
| `backend-node/` Suite (`c32f8da`) | Inspected source of `tests/unit.test.js` & `tests/api.test.js` via `git show` | **NOT RUN IN THIS AUDIT** (`backend-node/` is on `origin/main`, not checked out on current branch) | Satyam recorded 18 passed on 2026-12-03 in `c32f8da:tracker.md`, **but `api.test.js` skips live Atlas suite when `MONGODB_URI` is placeholder**, and must be re-verified after branch consolidation. |
| Satyam `frontend/` Build (`c32f8da`) | Inspected via `git show` | **NOT RUN IN THIS AUDIT** | Recorded as passing on 2026-12-03 in `c32f8da:tracker.md`; needs re-verification post-merge. |

---

## 2. Inventory of Existing Automated Tests

### 2.1 Node.js Backend Tests (`backend-node/tests/` on `c32f8da`)
1. **`unit.test.js` (6 unit tests):**
   - `normalizeEmail` lowercasing/trimming & `isValidEmail`
   - `normalizePhone` Indian 10-digit / `+91` normalization
   - `passwordStrengthError` + `bcryptjs` hashing/compare
   - `sanitizeText` HTML angle-bracket stripping
   - `sendOtpEmail` throws `SMTP_NOT_CONFIGURED` when unconfigured (no fake success)
   - `requireAuth` rejects unauthenticated & forged-header (`x-user-id`) requests (`401`)
   - JWT session token verification & tampered signature rejection
2. **`api.test.js` (18 assertions across 2 top-level tests: 1 DB-down 503 test + 17 subtests requiring live MongoDB Atlas):**
   - Connection failure handling (`503` on `/health` and `/register`)
   - Registration with BCrypt hash & duplicate email (`409`) / duplicate phone (`409`) blocking
   - Login success/failure (`401`)
   - Password recovery lifecycle (mocked Nodemailer transporter capturing OTP -> verify -> reset -> relogin)
   - Profile update (`PUT /users/profile`) preserving same user ID & rejecting unauthenticated (`401`)
   - Booking submission, duplicate booking / idempotency (`409`), cross-user booking access rejection (`403`)
   - Guest contact submission (`201`) & authenticated review submission (`201`)
   - Persistence across Mongoose disconnect/reconnect

**Gaps in `backend-node` Tests:**
- Does not test OTP expiration (>10m), 60-second resend cooldown (`429`), max 5 failed OTP attempts (`429`), SMTP delivery failure rollback, or anti-enumeration (`200` on unknown email).
- Does not test booking cancellation (`PATCH /bookings/:id/cancel`) cross-user protection (`403`) or package filtering (`GET /packages?category=`).
- Does not test notification listing or mark-read cross-user isolation (`404`).
- Does not test malformed ObjectId params cleanly across all endpoints.
- Zero tests for `Trips`, `ItineraryDays`, `ItineraryItems`, `Destinations`, `Places`, or `Google OAuth2` (none exist in Node yet).

### 2.2 Java Backend Tests (`backend/src/test/` on `integration/rehan-backend` — 30 Tests)
- `GhoomiApplicationTests` (1): Spring context + Hibernate DDL validation
- `HealthControllerTest` (2): Basic + deep DB health check
- `EmailServiceTest` (2): MIME recipient/subject/from/HTML+text/OTP/expiry/warning verification & SMTP timeout masking
- `AuthControllerTest` (7): CSRF, 401 guard, register/409/login/401/me/logout, full password recovery lifecycle, SMTP 503 rollback (no OTP saved), anti-enumeration without invoking mailSender, 60s cooldown preservation
- `CustomOAuth2UserServiceTest` (3): New Google user (`USER` role), existing user linking without password overwrite, deactivated user rejection
- `DestinationControllerTest` (7): Public destinations list, keyword query search, slug lookup, 404, places by destination, category filter (`RESTAURANT`, `ATTRACTION`), place detail & 404
- `TripControllerTest` (8): Unauthenticated guard, 3-day scaffolding on create, cross-user 404 tenant isolation, update & resume persistence, optimistic lock conflict (`409`), invalid date rejection (`400`), cascade delete, itinerary items CRUD & cross-user isolation

---

## 3. Consolidated Testing Plan (Post-Consolidation)

Once branches are unified and migration begins, execute these automated and manual gates:

1. **Unit Tests (`npm --prefix backend-node test`):**
   - All existing `unit.test.js` checks + Zod validator tests + deterministic budget calculation (paise rounding, negative/overflow rejection) + Trip date range & day scaffolding logic + OAuth2 user linking logic + HTML OTP mailer template checks.
2. **Integration Tests (Supertest + MongoDB Test DB / MongoMemoryServer or Isolated Test DB):**
   - Port all 30 Java behavioral assertions into Node (`Auth`, `OTP cooldown/5-attempts/expiry/SMTP-fail-rollback`, `Google OAuth2 mock`, `Destinations & Places catalog`, `Trips + Optimistic Lock 409 + Cross-user isolation 404/403 + Itinerary Days & Items`).
   - Run all Satyam `api.test.js` tests (Auth, Profile, Bookings idempotency/cancel, Contact, Reviews, Notifications, Payments `503` guard).
3. **Frontend Verification (`frontend/`):**
   - `npm run typecheck` (`tsc --noEmit`)
   - `npm run build` (`next build`)
   - E2E smoke test (Browser / Playwright): Signup -> Login -> Explore Destinations -> Create Trip -> Add Place to Itinerary Day -> Save & Reload -> Profile Update -> Booking Submit -> Logout -> Password Reset.
