# GHOOMI — Combined Multi-Developer Audit (`COMBINED_AUDIT.md`)

**Audit Date:** 2026-12-05  
**Final Approved Stack:** Next.js + React (Frontend) · Node.js + Express (Backend) · MongoDB (Database)  
**Audit Scope:** Complete comparison of `origin/main` (`c32f8da`, Satyam) and `integration/rehan-backend` (`0793e85` + local uncommitted fixes, Rehan), plus backups and specification documents.

---

## 1. Executive Summary & Preservation Mandate

Both developers delivered substantial, complementary Partition 1 functionality on separate branches:
- **Satyam (`origin/main` @ `c32f8da`):** Established `backend-node/` (Express + Mongoose + MongoDB `ghoomi_db`) with Auth, OTP password recovery, Profile/Preferences, Packages, Bookings, Payment fail-closed guard (`503`), Reviews, Contact Messages, and Notifications, plus connected Next.js pages (`/bookings`, `/reviews`, `/contact`, `/profile`), `GhoomiAppShell`, and `ToastProvider`.
- **Rehan (`integration/rehan-backend` @ `0793e85` + local fixes):** Completed Java/MySQL Partition 1 modules including Google OAuth2 login/linking, rich HTML + plain-text `EmailService` OTP emails, `Destination` & `Place` catalog (attractions/food/activities), `Trip` + `ItineraryDay` + `ItineraryItem` CRUD with optimistic locking and strict tenant isolation, and 30 passing Java unit/integration tests.

### Binding Preservation & Execution Rules
1. Preserve Satyam's existing Node.js backend (`backend-node/`) and frontend pages/components (`/bookings`, `/reviews`, `/contact`, `/profile`, `AppShell`, `ToastProvider`).
2. Migrate all valuable completed Java backend functionality into `backend-node/`.
3. Keep the Java backend (`backend/`) as a temporary reference until migration is verified.
4. **Do NOT rename `backend-node/` to `backend/` yet.**
5. **Do NOT delete backup files or Java code yet.**
6. **Do NOT merge branches or modify Git history without explicit approval.**
7. **Preserve all uncommitted local changes** currently on `integration/rehan-backend`:
   - `backend/src/main/java/com/ghoomi/common/config/SecurityConfig.java` (`ProviderManager(daoAuthenticationProvider())`)
   - `backend/src/main/java/com/ghoomi/modules/auth/AuthService.java` (`@Lazy AuthenticationManager`)
   - `backend/BACKEND_FULL_AUDIT.txt`
   - `frontend/next-env.d.ts`
   - `frontend/src/components/auth/brand-panel.tsx`
   - `tracker.md`

---

## 2. Branch & Backup Reality Check

| Location | Contents Verified | Critical Finding |
|---|---|---|
| `integration/rehan-backend` (checked out locally) | `backend/` (79 Java main files, 7 test files = 30 tests), auth-only `frontend/`, 6 `.bak`/`.pre-email-*` files, root specs | Contains the **complete** Java implementation (`8e334b4`, `9abc331`, `0793e85` + local `AuthenticationManager` fix). |
| `origin/main` @ `c32f8da` (inspected read-only via Git) | `backend-node/` (29 JS files + 2 test files), expanded `frontend/`, `backups/backend-java-mysql-2026-12-03/` | `backend-node/` + new frontend modules live here. **Backup warning:** `backups/backend-java-mysql-2026-12-03/` only captured commit `0f9e150` (pre-OAuth2, pre-Trip, pre-Destination, pre-EmailService). |
| `../Ghoomi-SAFE-BACKUP-20261109` | Pre-`9abc331` Java snapshot | Missing forgot-password OTP lifecycle, `EmailService`, `Destination`, `Place`, and `ItineraryItem`. |
| `backups/before-auth-20261107-013626`, `ghoomi-backup-20261107-012450`, `backend/entity-backup-20261107-003410` | Historical early-November snapshots | Preserved untouched for now; slated for post-migration cleanup only. |

---

## 3. Consolidated Gap, Security & Integration Findings

### 3.1 Existing Node.js Backend (`backend-node/`) Findings
- **Working Design Strengths:** Helmet, CORS allowlist, cookie-based `HttpOnly` JWT (`ghoomi_session` & `ghoomi_reset_grant`), rate limiters (`authLimiter`, `otpLimiter`, `apiLimiter`), `requireDatabase` 503 gate, pre-index duplicate check in `db.js`, idempotent `Booking` submission (`409`), fail-closed `POST /payments` (`503`), and `bcryptjs` cost 12.
- **Gaps & Risks:**
  1. **No CSRF / Origin validation** on cookie-authenticated mutating routes (`sameSite: 'lax'` only).
  2. **No session revocation (`tokenVersion`)** when a user logs out or resets their password.
  3. **`JWT_SECRET` / `RESET_TOKEN_SECRET` not asserted at startup** (`RESET_TOKEN_SECRET` falls back to `JWT_SECRET`).
  4. **`User.phone` is `required: true` + non-sparse unique index**, which will reject Google OAuth2 signups that lack a phone number.
  5. **`POST /auth/oauth/google/start` is a `503` stub** with no OAuth callback or account linking.
  6. **`utils/mailer.js` uses a minimal 4-line HTML body** instead of Java `EmailService`'s responsive template and masked email logging.
  7. **`zod` is installed in `package.json` but unused**; routes perform manual checks.
  8. **No RBAC middleware (`requireRole`)** despite `USER` / `PARTNER_APPLICANT` / `ADMIN` roles.
  9. **Booking edge cases:** `PATCH /bookings/:id/cancel` does not block cancelling `CONFIRMED_BY_PROVIDER` / `VERIFIED_PAID` bookings; `POST /bookings` accepts past `travelDate`.
  10. **`Package.estimatedPriceInr` uses rupee floats** instead of integer paise (`amountMinor` / `amountPaise`).

### 3.2 Java Capabilities Requiring Migration to Node.js
1. **Google OAuth2 (`IMP-02`):** Authorization URL + CSRF `state`, Google callback token/userinfo exchange, safe account linking without overwriting password hash, forced `USER` role, deactivated check, `?oauth=success|error` redirect.
2. **HTML + Plain-Text OTP Mailer (`IMP-02`):** Responsive HTML email template, plain-text fallback, security warning, masked email logs.
3. **Destination & Place Catalog (`IMP-04`):** `destinations` and `places` (`ATTRACTION`, `RESTAURANT`, `ACTIVITY`, `OTHER`) collections, keyword + category filters, `/api/v1/destinations/*` & `/api/v1/places/*`.
4. **Trip Wizard, Day Scaffolding, Versioning & Itinerary Items (`IMP-03` + `IMP-04`):** `trips`, `itinerary_days`, `itinerary_items` collections, `<= 60` day validation, automatic day scaffolding + date-change rebuild, optimistic locking (`version` -> `409`), strict owner isolation (`404`), and day-item CRUD.
5. **User Sub-Entities:** `SavedTraveller` & multi-record `EmergencyContact` CRUD.

### 3.3 Frontend Integration & UI Findings
1. **Divergent `auth-api.ts` Contracts:** Rehan's branch expects port `8080`, `XSRF-TOKEN`/`/auth/csrf`, `res.data`, and direct `/oauth2/authorization/google` redirect. Satyam's `c32f8da` expects port `5000`, no CSRF, `res.user`, and `POST /auth/oauth/google/start`.
2. **Removed OAuth Query Handler:** `c32f8da` removed `?oauth=success` / `?oauth=error` handling from `login-form.tsx` — must be restored cleanly during Phase 0 reconciliation.
3. **Missing Pages for Partition 1:** Public Home (`/` currently redirects to `/login`), Destinations & Places Discovery (`/destinations`, `/destinations/[slug]`), Trip Wizard & My Trips (`/plan/new`, `/my-trips`, `/trips/[id]`), Budget breakdown, Safety directory, and Admin views.

### 3.4 Testing Status Reality
- `integration/rehan-backend` `frontend/` TypeScript check (`npx tsc --noEmit`): **Verified PASS (exit code 0)** on 2026-12-05.
- `backend/` Java `mvn test`: **Previously verified 30/30 passing** (kept as reference only).
- `backend-node/` `npm test` & Satyam's `frontend/` `npm run build`: **NOT executed in this audit-only session** because `origin/main` is not checked out locally; both are marked **`NEEDS_VERIFICATION`** until Phase 0 workspace integration runs them directly.

---

## 4. Detailed Companion Documents
- Architecture: [FINAL_ARCHITECTURE.md](file:///c:/Users/ASUS/OneDrive/Desktop/ghomi/Ghoomi-Tourism-and-travel-website.-/docs/FINAL_ARCHITECTURE.md)
- Migration Plan & Atomic Task Breakdown: [MIGRATION_PLAN.md](file:///c:/Users/ASUS/OneDrive/Desktop/ghomi/Ghoomi-Tourism-and-travel-website.-/docs/MIGRATION_PLAN.md)
- API Contracts: [API_DOCUMENTATION.md](file:///c:/Users/ASUS/OneDrive/Desktop/ghomi/Ghoomi-Tourism-and-travel-website.-/docs/API_DOCUMENTATION.md)
- MongoDB Schemas & Indexes: [DATABASE_SCHEMA.md](file:///c:/Users/ASUS/OneDrive/Desktop/ghomi/Ghoomi-Tourism-and-travel-website.-/docs/DATABASE_SCHEMA.md)
- Feature-by-Feature Code Audit: [FEATURE_AUDIT.md](file:///c:/Users/ASUS/OneDrive/Desktop/ghomi/Ghoomi-Tourism-and-travel-website.-/docs/FEATURE_AUDIT.md)
- Testing Baseline & Plan: [TESTING_REPORT.md](file:///c:/Users/ASUS/OneDrive/Desktop/ghomi/Ghoomi-Tourism-and-travel-website.-/docs/TESTING_REPORT.md)
- Feature-Wise Tracker: [tracker.md](file:///c:/Users/ASUS/OneDrive/Desktop/ghomi/Ghoomi-Tourism-and-travel-website.-/tracker.md) & [CONSOLIDATION_TRACKER.md](file:///c:/Users/ASUS/OneDrive/Desktop/ghomi/Ghoomi-Tourism-and-travel-website.-/docs/CONSOLIDATION_TRACKER.md)
