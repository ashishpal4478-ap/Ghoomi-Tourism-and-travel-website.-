# GHOOMI — Historical Changelog & Session Archive

---

### 2026-12-09 — Complete Security Audit Remediation (`SEC-001`–`SEC-017`)
- **Follow-up Security Review Gaps Closed (`2026-12-09`):** Added `POST /users/email/change-challenge` (5m re-auth + existing-email step-up OTP) & anti-enumeration on `POST /users/email/change-request` for Google-only accounts (`SEC-003`), exposed `requestIp` & `userAgent` on `GET /admin/audit-logs` (`SEC-009`), added live `next start` HTTP security-header & `307` redirect tests in `frontend-security-runtime.test.js` (`SEC-006`), and added behavioral `auth-api.ts` redirect-allowlist & `sessionStorage` cleanup tests (`SEC-012`) — **`126/126` backend tests passing across 15 suites**.
- **P0 (`SEC-001`–`SEC-003`):** Closed conditional CSRF bypass (`csrf.js`, `auth.js`, `auth-api.ts` `/csrf` auto-init); gated `/auth/mobile/send-otp` & `/verify-otp` behind `MOBILE_LOGIN_ENABLED` while separating `/users/phone/*` verification; blocked unverified email edits on `/users/profile` (`403`) and added step-up + OTP `/users/email/change-request` & `/change-verify`.
- **P1 (`SEC-004`–`SEC-008`):** Upgraded `mongoose@^9.13.3`, `nodemailer@^10.6.5`, `zod@^4.6.7` (`npm audit --omit=dev`: `0` vulnerabilities); added uniform anti-enumeration OTP cooldowns + dummy hash timing parity; added CSP/HSTS/X-Frame-Options/Referrer/Permissions headers (`next.config.mjs`) + `middleware.ts` gate; locked down `Trip.preferences` bounded schema/model validation; enforced Google `email_verified === true` + `googleSub` consistency.
- **P2 (`SEC-009`–`SEC-017`) & Tests:** Added 15m Admin step-up freshness, peer-admin block (`403`), `requestIp`/`userAgent` in `AuditLog`, `adminLimiter`; configurable `TRUST_PROXY`; masked duplicate PII logs; `accounts.google.com` frontend URL lock + `clearTransientAuthStorage()`; server-derived `Booking.totalAmountMinor`; `HS256` JWT pinning; sanitized `.env.example` Atlas URI; and added `security-remediation.test.js` (`124/124` backend tests + `next build` pass).

### 2026-12-08 (Stage A–D Execution) — Complete Node.js & MongoDB Backend Migration (DB Hardening, Phases 3, 4 & 5)
- **Stage A (`DB-01`, `DB-02`, Missing Tests):** Removed redundant `Notification.js` `user_1` index, added missing indexes across `users`, `bookings`, `packages`, `payments`, `reviews`, `contact_messages`; added `resolveOptionalPackageId()` (`400`/`404`), central `CastError` -> `400`, runtime disconnect/error listeners, `estimatedPriceMinor` integer paise alignment, shared validation regexes, and `db-hardening.test.js` (`PATCH /bookings/:id/cancel` happy path, `GET /reviews`, `GET/POST /payments`).
- **Stage B (Phase 3 — `P3-01`–`P3-03`):** Added `Destination.js`, `Place.js` (`ATTRACTION`, `RESTAURANT`, `ACTIVITY`, `OTHER`), `catalogRoutes.js` (`/destinations*`, `/places*` with pagination, search, filters, sorting), idempotent `seedDestinations.js`, and `catalog.test.js` (porting all 7 Java `DestinationControllerTest` cases + extra validation/seeder tests).
- **Stage C (Phase 4 — `P4-01`–`P4-04`):** Added `Trip.js`, `ItineraryDay.js`, `ItineraryItem.js`, and `tripRoutes.js` (`/trips*`, `/trips/:id/preferences`, `/trips/:tripId/days/:dayId/items*` with `<=60` days, day scaffolding/rebuilding, `409` optimistic lock, `404` owner isolation, cascade delete, `itemOrder` reordering), plus `trip.test.js` (porting all 8 Java `TripControllerTest` cases + regressions).
- **Stage D (Phase 5 — `P5-01`–`P5-05`):** Added `SavedTraveller.js`, `EmergencyContact.js`, `/users/travellers*` & `/users/emergency-contacts*`; `TripBudgetItem.js`, `budgetCalc.js`, deterministic integer-paise `/trips/:id/budget*`; `GET /packages/:slug`, `GET /contact/my`, `SafetyResource.js` (`GET /safety/resources`), `AuditLog.js`, `requireRole('ADMIN')` `/admin/*` (`/audit-logs`, `/users*`, `/contacts`, `/contact/:id`, `/providers*`); `Provider.js` (`PLANNING_ONLY` default) + `POST /providers/manual-starter`; and `phase5.test.js`.

### 2026-12-08 (Earlier) — Modular Tracker Refactor & Satyam Handover Prep
- Refactored monolithic `tracker.md` into `docs/project/`, `docs/tracking/`, `docs/development/` + `HANDOVER.md`.
- Implemented Passwordless Email Login Modal (`EmailLoginModal`, `/auth/email/*`), Popup Google OAuth with automatic redirect fallback (`/oauth/complete`, `use-google-auth.ts`), and MSG91 SMS OTP endpoints & `MobileLoginModal` (`MOBILE_LOGIN_ENABLED=false` retained until live MSG91 creds).

### 2026-12-07 — Pathak Branch Audit, Variation 3 Login UI, Username Auth & DB Audit
- Ported Variation 3 slanted glass login card, lowercase `username` registration/availability + multi-identifier login, and audited MongoDB `ghoomi_db` collections.

### 2026-12-06 — Signup OTP Verification & Profile Fixes
- Implemented pending email verification (`PENDING_EMAIL`), fixed `BrandPanel` click-through & phone-less Google OAuth `/profile` saves.

### 2026-12-05 — Consolidation, Next.js 16.5.0 Upgrade, Security Hardening & OAuth2 Migration
- Consolidated `backend-node/` & frontend routes onto `consolidation/node-mongodb-migration`, hardened JWT `tokenVersion`/CSRF/Zod/mailer, upgraded `next` to `16.5.0`, migrated Google OAuth2.

### 2026-11-03 to 2026-11-10 — Legacy Java Bootstrapping (`integration/rehan-backend`)
- Implemented Java 21 / Spring Boot / Flyway MySQL `IMP-00`–`IMP-04` (`30/30` `mvn test` pass).
