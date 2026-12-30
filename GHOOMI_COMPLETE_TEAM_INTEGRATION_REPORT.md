# GHOOMI — Complete Team Integration Report (Frontend + Node Backend + Database)

**Date:** 2026-12-29  
**Current Integration Branch:** `fix/disable-index-sync-on-boot` (`HEAD`: `c82470a`, uncommitted working tree preserved; zero commits/pushes made)  
**Contributors Covered:**
- **Devendra Pathak (Frontend):** `origin/frontend/user-dashboard` (`7e58f74`, `b5269d9`, `ef9af04`, and `44ac381` selectively integrated)
- **Node.js Backend:** `backend-node/` (`c82470a` + consolidated Phase 1–6 controllers, services, validators, models, security & production hardening, plus `200 OK` booking idempotent replay)
- **Chandu (Database):** `https://github.com/chandrajeetrouniyar/GHOOMI-Database` · branch `feature/ghoomi-atlas-integration` · commit `b7cb656`

---

## 1. Pathak Frontend Integration Status — `PASS` (Selective Integration Complete Across All 4 Commits)

- All 14 dashboard states (`ef9af04`), `DashboardStates.tsx`, state CSS, `AuthGuard` session-expiry focus re-checks, booking cancellation modal + locks, profile completion modal (`CompleteProfileModal`), earlier auth/UI polish (`7e58f74` / `b5269d9`), and selective `44ac381` signup/login separation have been integrated onto the consolidated Next.js `16.5.0` frontend (`19` built routes).
- **Commit-by-Commit Preservation Checklist:**
  - `7e58f74` (**Integrated + Preserved**): Optional `icon` padding (`auth-field.tsx`), full-height unoptimized `brand-panel.tsx`, `.ghoomi-signup-glass`, and auth form polish.
  - `b5269d9` (**Integrated + Adapted**): Username/mobile identifiers, `CompleteProfileModal`, `AuthGuard`, email OTP, and OAuth wiring adapted to `backend-node` cookies/CSRF/MFA (`PUT /users/profile` + `409 USERNAME_TAKEN`).
  - `ef9af04` (**Selectively Integrated**): All 14 resilient dashboard states, offline read-only guard (`session === 'ready' && sessionValid.current && !!user`), `15s` `AbortController` timeouts, `AuthGuard` focus re-checks, booking cancellation `<dialog>` + locks, and `CompleteProfileModal` gate. Intentionally excluded: `/trips` static mock switch, `LOGOUT_REDIRECT = '/login'` overwrite, and `profile/page.tsx` `!phone.trim()` regression.
  - `44ac381` (**Selectively Integrated**): Removed passwordless `EmailLoginModal`/`EmailButton` from `/signup` so passwordless OTP login lives exclusively on `/login`, while **preserving** `GoogleButton` + `useGoogleAuth` and `/verify-otp?mode=signup` on `/signup`.
- Preserved all Phase 3–6 UI routes (`/destinations`, `/trips`, `/safety`, `/admin`, `/profile` MFA & Saved Travellers, `/verify-otp?mode=signup`, Google OAuth `useGoogleAuth`, username completion).
- Full per-state, commit-by-commit matrix, and 9-endpoint breakdown is documented in [GHOOMI_PATHAK_DASHBOARD_HANDOVER_AUDIT.md](./GHOOMI_PATHAK_DASHBOARD_HANDOVER_AUDIT.md).

---

## 2. Chandu Database Integration Status — `PARTIAL`

- **Remote Repository Check:** Running `git ls-remote https://github.com/chandrajeetrouniyar/GHOOMI-Database.git feature/ghoomi-atlas-integration` returned `remote: Repository not found` (private/inaccessible from unauthenticated CLI). Therefore, commit `b7cb656` migration scripts and Atlas-side docs inside Chandu's separate repository could **not** be directly inspected here.
- **Production Atlas Safety:** Per security rules, no production Atlas connection was attempted, no credentials were accessed or printed, no collections or indexes were dropped, and `SYNC_INDEXES_ON_BOOT=false` remains enforced in `backend-node/.env`, `backend-node/src/config/env.js`, and `backend-node/src/config/db.js`.
- **Local `ghoomi_db` & Mongoose Model Parity:** Inspecting our local `ghoomi_db` instance and all **18 Mongoose models** (`backend-node/src/models/*.js`) confirms exact structural alignment with Chandu's reported metrics (**18 collections**, **44 baseline documents**, **73 total indexes**: `18` `_id_` + `55` schema-declared indexes).

---

## 3. Backend Compatibility Status (`backend-node/`) — `PASS`

- `backend-node` connects via `connectToDatabase()` using `env.mongodbUri` (`MONGODB_URI`, database name `env.dbName` defaulting to `ghoomi_db`), connection pool tuning (`maxPoolSize: 20, minPoolSize: 2, serverSelectionTimeoutMS: 8000, socketTimeoutMS: 30000`), and `autoIndex: false`.
- `SYNC_INDEXES_ON_BOOT=false` (`env.syncIndexesOnBoot`) skips `Model.syncIndexes()` on boot unless explicitly enabled by an operator.
- Compatible with Pathak's `ef9af04` endpoints: `GET /api/v1/auth/me`, `GET/PUT /api/v1/users/profile` (supporting normalized unique `username`), `GET /api/v1/packages`, `GET/POST /api/v1/bookings` (including sequential & concurrent `200 OK` idempotent replay + `409 IDEMPOTENCY_KEY_MISMATCH`), `PATCH /api/v1/bookings/:id/cancel`, `GET /api/v1/notifications`, `PATCH /api/v1/notifications/:id/read`, plus `/api/v1/trips*` for My Trips.
- **Wishlist (`PASS` Backend / Frontend UI Pending):** Implemented `WishlistItem` (`wishlist_items`), `GET /api/v1/wishlist`, `POST /api/v1/wishlist`, and `DELETE /api/v1/wishlist/:itemType/:targetId` with `requireAuth`, `csrfAndOriginGuard`, active target checks, duplicate prevention, and `wishlist.test.js` (`7/7` PASS); Atlas deployment needs reviewed index creation under `SYNC_INDEXES_ON_BOOT=false`.
- **Commit `44ac381` (`PASS` — Selectively Integrated):** Removed passwordless `EmailLoginModal`/`EmailButton` from `/signup` so passwordless email OTP login remains dedicated to `/login`, while preserving `GoogleButton` + `useGoogleAuth` and `/verify-otp?mode=signup` on `/signup`.

---

## 4 & 5. Collection, Schema & Index Compatibility (`18` Collections / `73` Indexes)

Verified read-only across all `backend-node/src/models/*.js` files and local `ghoomi_db`:

| Collection Name | Mongoose Model | Verified Local Docs | Schema Custom Indexes | Total DB Indexes (incl. `_id_`) | Compatibility Notes |
|---|---|---:|---:|---:|---|
| `audit_logs` | `AuditLog` | 0 | 3 | 4 | IP/UA/actor audit indexes match |
| `bookings` | `Booking` | 0 | 7 | 8 | Includes `uniq_booking_code` & `uniq_user_idempotency_key` partial unique index |
| `contact_messages` | `ContactMessage` | 0 | 4 | 5 | Owner & status sort indexes match |
| `destinations` | `Destination` | 3 | 3 | 4 | Includes `uniq_destination_slug` & text search |
| `emergency_contacts` | `EmergencyContact` | 0 | 2 | 3 | Owner & E.164 lookup indexes match |
| `itinerary_days` | `ItineraryDay` | 0 | 2 | 3 | Includes `uniq_trip_day_index` |
| `itinerary_items` | `ItineraryItem` | 0 | 2 | 3 | Order & day lookup indexes match |
| `notifications` | `Notification` | 15 | 2 | 3 | Redundant `user_1` removed; `{ user: 1, createdAt: -1 }` & `{ user: 1, read: 1 }` |
| `packages` | `Package` | 3 | 4 | 5 | Includes `uniq_package_slug` & category/active sort indexes |
| `payments` | `Payment` | 0 | 5 | 6 | Includes `uniq_payment_tx_ref` |
| `places` | `Place` | 8 | 3 | 4 | Includes `place_text_search` |
| `providers` | `Provider` | 7 | 2 | 3 | Includes `uniq_provider_code` |
| `reviews` | `Review` | 0 | 3 | 4 | Package/created sort indexes match |
| `safety_resources` | `SafetyResource` | 4 | 3 | 4 | Includes `uniq_safety_slug` |
| `saved_travellers` | `SavedTraveller` | 0 | 1 | 2 | Owner sort index matches |
| `trip_budget_items` | `TripBudgetItem` | 0 | 2 | 3 | Trip/owner/category & sort indexes match |
| `trips` | `Trip` | 0 | 2 | 3 | Owner status/updated indexes match |
| `users` | `User` | 4 | 5 | 6 | `uniq_user_email`, `uniq_user_phone`, `uniq_user_google_sub`, case-insensitive `uniq_user_username`, `isActive_1_role_1` |
| **Totals** | **18 models** | **44 docs** | **55 custom** | **73 indexes** | **Exact 18-collection / 73-index parity verified locally** |

*No missing or conflicting indexes were detected between Mongoose schemas and local `ghoomi_db`; direct Atlas index verification remains `PARTIAL` until authorized against Atlas.*

---

## 6. Booking & Payment Status Compatibility

- **`Booking.status`:** `PENDING_REVIEW` (forced on create) · `CONFIRMED_BY_PROVIDER` (protected against automatic client cancel -> `409`) · `CANCELLED` (atomic user cancel of unconfirmed/unpaid booking).
- **`Booking.paymentStatus`:** `UNPAID` (forced on create; `totalAmountMinor` server-computed in integer paise) · `VERIFIED_PAID` · `FAILED`.
- **`Payment.status`:** `INITIATED` · `VERIFIED` · `FAILED` (`POST /api/v1/payments` returns `503` until live payment gateway integration).
- **Idempotency (`POST /api/v1/bookings`) — `PASS`:** Identical sequential and concurrent duplicate requests with the same per-user `idempotencyKey` are deduplicated by `uniq_user_idempotency_key` and return **HTTP `200 OK`** (`idempotentReplay: true`, preserved `booking`) with strictly 1 DB record; parameter mismatches with the same key return `409 IDEMPOTENCY_KEY_MISMATCH`, and non-idempotent active-trip duplicates return `409`. Cross-user `idempotencyKey` reuse is isolated per `req.user._id`.

---

## 7. Remaining Configuration Requirements

1. **Database / Atlas (`backend-node/.env`):** Set authorized Atlas `MONGODB_URI`, keep `MONGODB_DB_NAME=ghoomi_db`, and **keep `SYNC_INDEXES_ON_BOOT=false`**. Use TLS, least-privilege Atlas DB user, IP allowlist, and verified automated backups.
2. **Backend Secrets:** Configure strong distinct `JWT_SECRET` and `RESET_TOKEN_SECRET`, production `CORS_ALLOWED_ORIGINS`, `COOKIE_SECURE=true` (under HTTPS), `TRUST_PROXY=1` (behind reverse proxy), and `REDIS_URL` (`rate-limit-redis` via `storeFactory`) before multi-instance scaling.
3. **External Auth & Gateways:** Live Google OAuth (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, callback URI), SMTP credentials, MSG91 (`MSG91_AUTH_KEY`, `MSG91_TEMPLATE_ID` before enabling `MOBILE_LOGIN_ENABLED=true`), and payment merchant credentials.
4. **Database Access for Repo Review:** Grant read access to `chandrajeetrouniyar/GHOOMI-Database` (`feature/ghoomi-atlas-integration` `b7cb656`) or add its migration README/scripts into a shared docs location if review in CI is required.

---

## 8. Security Findings

- **CSRF, JWT & Cookies:** Double-submit `X-XSRF-TOKEN` enforced on cookie-authenticated mutations; JWT `HS256` pinned with `tokenVersion` revocation; `ghoomi_session` & `ghoomi_reset_grant` are `HttpOnly`.
- **Owner Isolation & RBAC:** Database-level ownership enforced on bookings, notifications, trips, travellers, emergency contacts, and profile updates; admin endpoints enforce `requireRole('ADMIN')`, 15m step-up freshness, peer-admin guard, and IP/UA `AuditLog`.
- **Session Expiry & Offline Read-Only Guard (`ef9af04`):** `AuthGuard` and `Dashboard` clear in-memory private state on `401` and render `<SessionExpiredState />`; offline view strictly requires an active prior verified in-memory session (`session === 'ready' && sessionValid.current && !!user`) and blocks mutations while offline.
- **Data Exposure Check:** Zero `.env` secrets or MongoDB URIs printed or staged; `SYNC_INDEXES_ON_BOOT=false` verified intact.

---

## 9. Tests Completed

- **Frontend TypeScript (`npm --prefix frontend run typecheck`):** **PASS (`0` errors, exit `0`)**.
- **Frontend Production Build (`npm --prefix frontend run build`):** **PASS (`19` routes + `Proxy (Middleware)`, exit `0`)**.
- **Backend Full Test Run (`npm --prefix backend-node test` across all 21 `*.test.js` files, local `ghoomi_db`, `SYNC_INDEXES_ON_BOOT=false`, mocked SMTP/OAuth HTTP/SMS):** **170/170 PASS (`0` failed, `0` skipped, `24.8s`)** — includes `wishlist.test.js` (`7/7` PASS), booking `200` idempotent replay/race/cross-user tests, and `44ac381` separation checks.
- **Read-Only Local DB Schema & Index Audit:** Verified `18` collections, `44` baseline docs, and `73` total indexes matching all `18` Mongoose models (`SYNC_INDEXES_ON_BOOT=false`).

---

## 10. Remaining Blockers

1. **Chandu Repo Access (`PARTIAL`):** `https://github.com/chandrajeetrouniyar/GHOOMI-Database` returned `Repository not found`; commit `b7cb656` scripts & Atlas-side live connectivity unverified from this environment.
2. **Wishlist Frontend Integration (`PARTIAL`):** Backend API + tests (`wishlist.test.js`) are complete; frontend Wishlist UI hooks and reviewed Atlas index creation (`wishlist_items`, `SYNC_INDEXES_ON_BOOT=false`) remain pending.
3. **External Credentials & Live E2E (`BLOCKED` / `PARTIAL`):** Live MSG91 SMS (`MOBILE_LOGIN_ENABLED=false`), live payment gateway (`503`), live Redis store, and interactive live Chrome walkthrough (Google Consent + offline/reconnect simulation).

---

## 11. Final Team Integration Readiness

| Track | Status | Summary |
|---|---|---|
| Pathak Frontend (`7e58f74`, `b5269d9`, `ef9af04`, `44ac381`) | **PASS (Selectively Integrated)** | All 4 commits audited & selectively integrated without losing OAuth, MFA, username/mobile auth, signup OTP, or resilient dashboard states |
| Rehan Node Backend (`backend-node/`) | **PASS** | All 21 test suites (`170/170`), CSRF/JWT/MFA/RBAC, username profile update, `200` booking idempotent replay, Wishlist CRUD, and catalog/trip APIs verified |
| Chandu Atlas DB (`b7cb656`) | **PARTIAL** | 18-collection / 73-index structure matches Mongoose models & local `ghoomi_db` (`44` docs) 1:1; remote repo `b7cb656` & live Atlas connectivity unverified (`Repository not found` + no prod Atlas connection made) |
| Combined Production Readiness | **PARTIAL (Staging/Dev Ready)** | Codebase, build, and automated tests are green; external infra/credentials (`Atlas RBAC/TLS verification`, `Redis`, `MSG91`, `Payment Gateway`, `Live Browser OAuth QA`) remain prerequisites before production launch |
