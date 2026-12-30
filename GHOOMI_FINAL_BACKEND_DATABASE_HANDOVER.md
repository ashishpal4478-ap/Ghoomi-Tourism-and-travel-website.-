# GHOOMI — Final Backend & Database Integration Handover Report

**Date:** 2026-12-30  
**Target GitHub Repository:** `https://github.com/ashishpal4478-ap/Ghoomi-Tourism-and-travel-website.-`  
**Target Branch:** `integration/rehan-backend`  
**Verified Base & Implementation Commit:** `7765a4c08aefe5ebc07d83d0f49d686f3c93d845` *(on top of `c82470a` and prior `origin/integration/rehan-backend` `ab7ffa9`; finalized by the subsequent fast-forward handover commit adding this file)*  
**Audited Team Branches:**
- **Devendra Pathak (Frontend):** `origin/frontend/user-dashboard` (`7e58f74`, `b5269d9`, `ef9af04`, `44ac381`)
- **Chandu (Database):** `https://github.com/chandrajeetrouniyar/GHOOMI-Database` · branch `feature/ghoomi-atlas-integration` (`b7cb656d36897472ad06c2504f8e50dc213b6be9`)

---

## 1. Local Database Audit Findings (`ghoomi_db`)

Independent read-only inspection of the local MongoDB database (`ghoomi_db`) directly via `mongoose` (`connectToDatabase` omitted here to avoid index mutation; zero credentials printed) verified:
- **Collections (`19`):** `audit_logs`, `bookings`, `contact_messages`, `destinations`, `emergency_contacts`, `itinerary_days`, `itinerary_items`, `notifications`, `packages`, `payments`, `places`, `providers`, `reviews`, `safety_resources`, `saved_travellers`, `trip_budget_items`, `trips`, `users`, `wishlist_items`.
- **Total Documents (`44`):** `users: 4`, `notifications: 15`, `providers: 7`, `places: 8`, `safety_resources: 4`, `destinations: 3`, `packages: 3` (`0` docs across remaining transactional/planning collections at baseline).
- **Total Indexes (`76`):** `19` `_id_` primary indexes + `57` secondary/unique/text/partial indexes matching all 19 Mongoose model definitions in `backend-node/src/models/`.
- **Boot Safety Preserved:** `SYNC_INDEXES_ON_BOOT=false`, `autoIndex: false`, and `autoCreate: false` prevent Mongoose from altering remote Atlas collections or indexes unexpectedly during application startup.

---

## 2. Chandu Repository Comparison (`GHOOMI-Database` · `b7cb656`)

Cloned read-only to an external scratch workspace (`feature/ghoomi-atlas-integration` HEAD `b7cb656`) and diffed against `integration/rehan-backend`:
- **Base Commit in Chandu Repo:** `7b9a8d4` (`feat: migrate Ghoomi to Node.js and MongoDB`), plus `b7cb656` (`feat: integrate MongoDB Atlas with safe index synchronization`).
- **Exact Delta in `b7cb656` (`3` files, `+12 / -2` lines):**
  - `backend-node/.env.example`: Documented `SYNC_INDEXES_ON_BOOT=false` and placeholder Atlas URI.
  - `backend-node/src/config/env.js`: Added `env.syncIndexesOnBoot`.
  - `backend-node/src/config/db.js`: Added `autoCreate: false` and gated `syncAllIndexesSafely()` on `env.syncIndexesOnBoot`.

### Gap Analysis

| Category | Findings |
|---|---|
| **Already Existed (Both Repos)** | Base 7 Mongoose models (`User`, `Package`, `Booking`, `Notification`, `Review`, `ContactMessage`, `Payment`), `autoIndex: false`, `env.syncIndexesOnBoot` parity (`c82470a`), basic `seedPackages.js`. |
| **Aligned / Integrated from `b7cb656`** | Added `autoCreate: false` to `mongoose.connect(...)` in `backend-node/src/config/db.js` and documented `SYNC_INDEXES_ON_BOOT=false` in `backend-node/.env.example`. |
| **Missing in Chandu Repo (Supplied by `backend-node/`)** | 12 additional Mongoose models (`Destination`, `Place`, `Trip`, `ItineraryDay`, `ItineraryItem`, `SavedTraveller`, `EmergencyContact`, `TripBudgetItem`, `SafetyResource`, `AuditLog`, `Provider`, `WishlistItem`), `Notification` redundant `user_1` index cleanup, `Booking.totalAmountMinor` + query indexes, `User` TOTP MFA / pending-email step-up / role index, `seedDestinations.js`, controller/service/validator layering, and 12 additional test suites. |
| **Modified Safely** | Extended `syncAllIndexesSafely()` (`db.js`) for all 19 models (executed only when an operator explicitly sets `SYNC_INDEXES_ON_BOOT=true`), upgraded `mongoose` to `^9.13.5` (patching `GHSA-5cx5-32j5-vrmm`), wired `username` profile updates, booking `200` idempotent replay, and Wishlist APIs. |
| **Unchanged (Protected / Reference)** | Legacy Java reference backend (`backend/`), including `BACKEND_FULL_AUDIT.txt`, `SecurityConfig.java`, and `AuthService.java`; local `.env` / `.env.local` secrets and local MongoDB data remain untouched. |

---

## 3. Collections and Schema Summary (`19` Models / `76` Indexes locally)

| Collection | Mongoose Model | Local Docs | Total DB Indexes (incl. `_id_`) | Key Schema Constraints & Indexes |
|---|---|---:|---:|---|
| `users` | `User` | 4 | 6 | `uniq_user_email`, `uniq_user_username` (partial lowercase collation), `uniq_user_phone` (partial), `uniq_user_google_sub` (partial), `{ isActive: 1, role: 1 }`; `mfa.*`, `pendingEmail*` |
| `notifications` | `Notification` | 15 | 3 | `{ user: 1, createdAt: -1 }`, `{ user: 1, read: 1 }` *(redundant `user_1` removed)* |
| `bookings` | `Booking` | 0 | 8 | `uniq_booking_code`, `uniq_user_idempotency_key` (partial string filter), active duplicate guard, `totalAmountMinor` integer paise, sort/status/package indexes |
| `packages` | `Package` | 3 | 5 | `uniq_package_slug`, `estimatedPriceMinor` integer paise, category/active sort indexes |
| `payments` | `Payment` | 0 | 6 | `uniq_payment_tx_ref`, integer `amountPaise`, user/booking/status indexes |
| `reviews` | `Review` | 0 | 4 | `{ createdAt: -1 }`, `{ packageId: 1, createdAt: -1 }` |
| `contact_messages` | `ContactMessage` | 0 | 5 | Owner & status sort indexes |
| `destinations` | `Destination` | 3 | 4 | `uniq_destination_slug`, `{ active: 1, name: 1 }`, `destination_text_search` |
| `places` | `Place` | 8 | 4 | `{ destination: 1, active: 1, category: 1, name: 1 }`, `place_text_search`, integer `estimatedCostMinor` |
| `trips` | `Trip` | 0 | 3 | `{ owner: 1, updatedAt: -1 }`, `{ owner: 1, status: 1, updatedAt: -1 }`, `version` optimistic lock, bounded `preferences` |
| `itinerary_days` | `ItineraryDay` | 0 | 3 | `uniq_trip_day_index`, `{ trip: 1, dayDate: 1 }` |
| `itinerary_items` | `ItineraryItem` | 0 | 3 | `{ itineraryDay: 1, itemOrder: 1 }`, `{ trip: 1, itineraryDay: 1 }` |
| `saved_travellers` | `SavedTraveller` | 0 | 2 | `{ owner: 1, createdAt: -1 }` |
| `emergency_contacts` | `EmergencyContact` | 0 | 3 | `{ owner: 1, createdAt: -1 }`, `{ owner: 1, contactPhoneE164: 1 }` |
| `trip_budget_items` | `TripBudgetItem` | 0 | 3 | `{ trip: 1, owner: 1, category: 1 }`, `{ owner: 1, createdAt: -1 }`, integer `amountMinor` |
| `safety_resources` | `SafetyResource` | 4 | 4 | `uniq_safety_slug`, active/priority/category/region indexes |
| `audit_logs` | `AuditLog` | 0 | 4 | Actor, createdAt, targetModel/targetId indexes (`requestIp`, `userAgent`) |
| `providers` | `Provider` | 7 | 3 | `uniq_provider_code`, `PLANNING_ONLY` capability mode |
| `wishlist_items` | `WishlistItem` | 0 | 3 | **`uniq_user_wishlist_item` (`{ user: 1, itemType: 1, targetId: 1 }` unique), `{ user: 1, createdAt: -1 }`** |

---

## 4. Pathak Dashboard Persistence Integration

All four Pathak commits (`7e58f74`, `b5269d9`, `ef9af04`, `44ac381`) are selectively integrated on `frontend/` with existing UI design, Phase 3–6 routes, Google signup/OAuth, MFA, and OTP verification preserved:
- **UI-Only Resilient States (No DB collections required):** `SectionSkeleton`, `DashboardSkeleton`, `EmptyState`, `ErrorState`, `OfflineState` (in-memory read-only display gated strictly on verified `USER` session), `SessionExpiredState`, `RefreshIndicator`, `FirstTimeUserState`, `IncompleteProfileState`, `15s` `AbortController` timeouts (`authApi.me(signal)` + `ghoomiApi`), tab-focus re-checks (`AuthGuard`), and duplicate-click locks (`submissionLock`, `cancellationLock`, `savingLock`).
- **DB-Backed User Features:**
  - `GET /api/v1/auth/me` & `GET/PUT /api/v1/users/profile`: Hydrates profile + completion modal (`CompleteProfileModal`) and persists `name`, normalized unique `username` (`409 USERNAME_TAKEN`), optional `phone`, and `preferences`.
  - `GET /api/v1/packages` & `GET/POST /api/v1/bookings` & `PATCH /api/v1/bookings/:id/cancel`: Lists catalog packages and user-owned bookings, enforces booking `<dialog>` confirmation and server-computed integer-paise totals.
  - `GET /api/v1/notifications` & `PATCH /api/v1/notifications/:id/read`: User-scoped alerts and read toggles.
  - `GET /api/v1/trips`: Consolidated live `My Trips` dashboard integration retained.
  - `GET/POST /api/v1/wishlist` & `DELETE /api/v1/wishlist/:itemType/:targetId`: Backend persistence is complete and tested; frontend Wishlist heart/saved UI wiring on top of `DashboardStates.tsx` (`'wishlist'` stub) remains pending for frontend UI integration.

---

## 5. Wishlist & Booking Implementation Details

- **Wishlist (`/api/v1/wishlist`):**
  - Model `WishlistItem` (`wishlist_items`) supports `itemType` enum `['PACKAGE', 'DESTINATION', 'PLACE']` and canonical 24-hex ObjectId `targetId`.
  - `GET /api/v1/wishlist` (`?itemType=&limit=1..100`) returns newest-first user-scoped items batch-hydrated with active public catalog summaries (`Package.isActive: true`, `Destination.active: true`, `Place.active: true`).
  - `POST /api/v1/wishlist` validates `itemType` & `targetId` (`400`), rejects missing/inactive catalog targets (`404`), and enforces per-user uniqueness (`201 Created` on insert; `200 OK` with `alreadySaved: true` on sequential or concurrent `E11000` duplicates).
  - `DELETE /api/v1/wishlist/:itemType/:targetId` validates route params (`400`) and atomically deletes `{ user: req.user._id, itemType, targetId }` (`404` for missing or cross-user items).
- **Booking Idempotency (`POST /api/v1/bookings`):**
  - Per-user `uniq_user_idempotency_key` + `matchesIdempotentBooking()` checks sequential and concurrent `E11000` retries.
  - Identical user + `idempotencyKey` + booking payload returns **HTTP `200 OK`** (`{ success: true, idempotentReplay: true, booking }`) with a single database document.
  - Same user + `idempotencyKey` with differing payload returns **HTTP `409 Conflict`** (`code: 'IDEMPOTENCY_KEY_MISMATCH'`).
  - Different users using identical `idempotencyKey` strings remain completely isolated.

---

## 6. Authentication & Security Audit

- **Password Hashing & Policy:** BCrypt (`bcryptjs`) hashing with strict strength rules; Google OAuth linking never overwrites existing local `passwordHash`.
- **Sessions, JWT & Cookies:** `HS256` algorithm pinned on `ghoomi_session` (`HttpOnly`, `SameSite=Lax`) and `ghoomi_reset_grant` (`RESET_TOKEN_SECRET` enforced distinct from `JWT_SECRET`); `User.tokenVersion` revocation checked on `requireAuth` and incremented on logout/reset/MFA changes.
- **CSRF & Origin Guard:** `csrfAndOriginGuard` enforces `Sec-Fetch-Site` check, `CORS_ALLOWED_ORIGINS` origin/referer validation, and unconditional `XSRF-TOKEN` double-submit validation on cookie-authenticated mutations.
- **OTP & OAuth:** Cryptographic 6-digit OTPs stored as BCrypt hashes (`select: false`), `5m`/`10m` expiry, `60s` cooldown, 5-attempt lockout, delivery-failure rollback, anti-enumeration uniform responses, strict `email_verified === true` and `googleSub` checks, `MOBILE_LOGIN_ENABLED=false` safety lock.
- **MFA & Authorization:** RFC-6238 TOTP (`AES-256-GCM` encrypted secret + 8 single-use recovery codes), database-level `{ user / owner: req.user._id }` ownership isolation, `requireRole('ADMIN')` + 15m step-up freshness + peer-admin block + IP/UA `AuditLog`.
- **Input Validation, Rate Limiting & Hygiene:** Zod `validateBody`, `Helmet` + Next.js CSP/HSTS/X-Frame-Options/Referrer/Permissions security headers, `apiLimiter`/`authLimiter`/`otpLimiter`/`adminLimiter` (`storeFactory` ready for Redis), central `CastError` -> `400` and PII/URI/JWT redaction via `sanitizeLogText()`.
- **Dependency Security:** `npm --prefix backend-node audit --omit=dev` -> **`0` vulnerabilities** (`mongoose@^9.13.5`); `npm --prefix frontend audit --omit=dev` -> **`0` vulnerabilities**.

---

## 7. Migration & Index Sync Status

- `SYNC_INDEXES_ON_BOOT=false`, `autoIndex: false`, and `autoCreate: false` remain enforced across `backend-node/.env.example`, `src/config/env.js`, and `src/config/db.js`.
- Seeders `npm --prefix backend-node run seed:packages` and `npm --prefix backend-node run seed:destinations` are idempotent insert-only scripts.
- **Target/Atlas Operator Action Required:** Before enabling live Wishlist / Trip / Catalog / Admin writes on a fresh or pre-migrated MongoDB Atlas cluster where automatic index sync is disabled (`SYNC_INDEXES_ON_BOOT=false`), run a reviewed maintenance index sync (e.g. `WishlistItem.syncIndexes()`, `Trip.syncIndexes()`, `Destination.syncIndexes()`, `Place.syncIndexes()`, `Booking.syncIndexes()`, `User.syncIndexes()`) after confirming zero conflicting duplicate keys.

---

## 8. Atlas Verification Status — `PARTIAL`

- Per database safety rules, **no production MongoDB Atlas cluster was connected to or modified** from this environment, and no production credentials were accessed or printed.
- Full runtime schema, index, query, concurrency, and test verification completed locally against `ghoomi_db` (`19` collections, `44` baseline docs, `76` indexes) and `mongoose@^9.13.5`.

---

## 9. Backend Test Results

Executed `npm --prefix backend-node test` (`node --test tests/*.test.js`) against local `ghoomi_db` (`SYNC_INDEXES_ON_BOOT=false`, mocked SMTP/OAuth HTTP/SMS):
- **Total Suites (`21` files):** `api`, `architecture-layers`, `auth-otp-oauth-fixes`, `catalog`, `dashboard`, `db-hardening`, `e2e-user-journeys`, `email-login`, `frontend-security-runtime` (live `next start`), `mobile-otp`, `oauth`, `pathak-integration`, `phase5`, `production-readiness`, `security`, `security-remediation`, `signup-otp`, `trip`, `unit`, `username-identifier-auth`, `wishlist`.
- **Result:** **`170` / `170` PASS (`0` failed, `0` skipped, exit `0`, `26.3s`)**.

---

## 10. Frontend Typecheck & Build Results

- **Typecheck (`npm --prefix frontend run typecheck`):** **`tsc --noEmit` PASS (`0` errors, exit `0`)**.
- **Production Build (`npm --prefix frontend run build`):** **`next build --webpack` (`Next.js 16.5.0`) PASS (`19/19` static/dynamic routes + `ƒ Proxy (Middleware)`, exit `0`)**.
- **Git Diff Hygiene (`git diff --check`):** **Exit `0`** (zero trailing-whitespace or conflict-marker errors).

---

## 11. Commit Details

- **Previous Remote Ancestor (`origin/integration/rehan-backend`):** `ab7ffa9` (`feat: consolidate full Ghoomi project integration`)
- **Opt-In Index Sync Base:** `c82470a` (`fix: make MongoDB index sync opt-in`)
- **Verified Integration Implementation Commit:** `7765a4c08aefe5ebc07d83d0f49d686f3c93d845` (`feat: complete backend, database, Pathak dashboard, and wishlist integration` — 59 reviewed files)
- **Final Handover Commit (`HEAD` on `origin/integration/rehan-backend`):** Follow-up docs commit immediately on top of `7765a4c08aefe5ebc07d83d0f49d686f3c93d845` adding this report (zero secrets, `.env*`, debug logs, or backup artifacts staged).

---

## 12 & 13. Final GitHub Repository, Branch & Push Hash

- **GitHub Repository:** `https://github.com/ashishpal4478-ap/Ghoomi-Tourism-and-travel-website.-`
- **Pushed Branch:** `integration/rehan-backend`
- **Exact Pushed Commit Hash:** Fast-forward handover tip commit built directly from `7765a4c08aefe5ebc07d83d0f49d686f3c93d845` (exact tip SHA verified immediately after `git push origin integration/rehan-backend` in the final delivery report).

---

## 14. Remaining Blockers & Pending Work

1. **Production Atlas Verification (`PARTIAL`):** Authorized DBA/operator must apply/verify secondary & `wishlist_items` indexes on Atlas (keeping `SYNC_INDEXES_ON_BOOT=false`), confirm TLS/RBAC/IP allowlist/backups, and run `seed:packages` + `seed:destinations` on the target cluster if empty.
2. **External Credentials (`BLOCKED`):**
   - `MSG91_AUTH_KEY` + DLT `MSG91_TEMPLATE_ID` required before flipping `MOBILE_LOGIN_ENABLED=true` (remains `false`).
   - Live payment gateway merchant & webhook verification (`POST /api/v1/payments` intentionally stays `503`).
   - Shared Redis (`REDIS_URL` + `rate-limit-redis` via `storeFactory`) before multi-instance production scaling.
3. **Frontend Wishlist UI & Live Browser QA (`PENDING`):** Wire Wishlist toggle/saved list components in `frontend/` to `/api/v1/wishlist` and run an interactive live browser Google OAuth consent + offline/reconnect QA session (`:3000` / `:5000`).
