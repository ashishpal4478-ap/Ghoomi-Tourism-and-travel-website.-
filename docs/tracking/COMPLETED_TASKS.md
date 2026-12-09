# GHOOMI — Completed Tasks & Verified Modules

Statuses: **VERIFIED** (automated tests + checks observed passing) · **COMPLETED** (code implemented, automated or manual verification noted).

---

## 1. Phase 0 — Consolidation & Workspace Setup (`VERIFIED`)

| ID | Module | Summary | Status |
|---|---|---|---|
| `P0-01` | Workspace & Git Preservation | Branched `consolidation/node-mongodb-migration`; preserved Java `backend/`, docs, and backups | `VERIFIED` |
| `P0-02` | Branch Consolidation | Integrated `backend-node/` and Satyam `frontend/` pages cleanly | `VERIFIED` |
| `P0-03` | Auth API & OAuth Query Sync | Consolidated `auth-api.ts`, CSRF forwarding, `ToastProvider`, `?oauth=success\|error` | `VERIFIED` |
| `P0-04` | Dependencies & Local Env | Installed `backend-node` & Next `16.5.0` packages; local `ghoomi_db` & `.env.local` aligned (`:5000`) | `VERIFIED` |
| `P0-05` | Baseline Test Gate | Replaced by full `backend-node` automated suite + `next build` | `VERIFIED` |

---

## 2. Stage A — Database, Validation & Test Hardening (`VERIFIED`)

| ID | Module | Summary | Status |
|---|---|---|---|
| `DB-01` | Index & Schema Cleanup | Verified and removed redundant `Notification` `user_1` index (`user_1_createdAt_-1` + `{ user: 1, read: 1 }`); added sort/query indexes on `bookings`, `packages`, `payments`, `reviews`, `contact_messages`, and `users` | `VERIFIED` (`db-hardening.test.js`) |
| `DB-02` | Connection, Cast & Validation | Added `resolveOptionalPackageId()` (`400` invalid ObjectId / `404` missing active package), central `CastError` -> `400` in `errorHandler.js`, runtime `error`/`disconnected` listeners + multi-collection duplicate check in `db.js`, shared regexes in `normalize.js`, and integer minor paise fields (`Package.estimatedPriceMinor`, `Booking.totalAmountMinor`) | `VERIFIED` (`db-hardening.test.js`) |
| `NODE-01`–`02`, `04`–`10` | Core Node Modules & Missing Tests | Health, Auth Core, Profile, Packages, Bookings (`PATCH /bookings/:id/cancel` happy path + isolation), Payments (`GET /payments` + `POST` `503` guard), Reviews (`GET /reviews` + `POST`), Contact (`POST` + `GET /contact/my`), Notifications | `VERIFIED` (`api.test.js`, `dashboard.test.js`, `db-hardening.test.js`) |

---

## 3. Phase 1 & Phase 2 — Security Hardening, Auth & OAuth2

| ID | Deliverable | Details | Status |
|---|---|---|---|
| `P1-01`–`06` | Security, CSRF, Zod, Mailer, Negative Guards | Boot secret validation, `tokenVersion` revocation, `csrfAndOriginGuard`, Zod validation, HTML+text OTP mailer, booking/OTP negative guards | `VERIFIED` (`security.test.js`) |
| `P2-01`–`04` | Google OAuth2 Backend & Creds | Optional `phone` partial index, `oauthService.js`, `/oauth/google*` redirect & popup `/oauth/complete`, local OAuth env configured | `VERIFIED` (`oauth.test.js`, mocked Google HTTP) |
| `AUTH-01` | Signup Email OTP | Pending `PENDING_EMAIL` account, `10m` OTP, `60s` cooldown, `5` attempts, SMTP rollback, `/verify-otp?mode=signup` | `VERIFIED` (`signup-otp.test.js`, mocked SMTP) |
| `AUTH-02` | Username Registration & Check | Normalized `[a-z0-9._]`, `uniq_user_username` partial case-insensitive unique index, `/auth/username/check` | `VERIFIED` (`username-identifier-auth.test.js`) |
| `AUTH-03` | Multi-Identifier & MSG91 Mobile OTP | Email/username/verified-mobile login; MSG91 `/mobile/send-otp` & `/verify-otp` (`5m`, `60s`, `5` attempts), `MobileLoginModal`, `phoneVerified` reset (`MOBILE_LOGIN_ENABLED=false` safely retained without MSG91 creds) | `VERIFIED` (`mobile-otp.test.js`, mocked SMS) |
| `AUTH-04` | Passwordless Email Login Modal | `POST /auth/email/send-otp` & `/verify-otp`, `EmailLoginModal` + `getPostLoginRoute()` | `VERIFIED` (`email-login.test.js`, mocked SMTP) |
| `NODE-03` | Forgot Password Lifecycle | `/password/forgot`, `/verify-otp` (`ghoomi_reset_grant`), `/password/reset` + `tokenVersion` bump | `VERIFIED` (`security.test.js`, mocked SMTP) |
| `FE-01B`, `FE-02` | Login Glass UI, Landing & Dashboard | Variation 3 slant (`globals.css`), `LandingPage.tsx`, protected `Dashboard.tsx`, role routing | `VERIFIED` (`next build`, `dashboard.test.js`) |

---

## 4. Phase 3 — Destination, Food & Activity Catalog (`VERIFIED`)

| ID | Deliverable | Details | Status |
|---|---|---|---|
| `P3-01` | `Destination` & `Place` Models | `Destination.js` & `Place.js` (`ATTRACTION`, `RESTAURANT`, `ACTIVITY`, `OTHER`), integer `estimatedCostMinor`, source attribution, text + compound indexes | `VERIFIED` (`catalog.test.js`) |
| `P3-02` | Public Catalog APIs | `GET /destinations`, `/destinations/:slug`, `/destinations/:id/places`, `/places`, `/places/:id` with pagination, search, category/destination filters, sort | `VERIFIED` (`catalog.test.js`) |
| `P3-03` | Seeder & Ported Catalog Tests | Idempotent `seedDestinations.js` (`seed:destinations`) + all 7 ported `DestinationControllerTest` cases + extra validation/seeder tests | `VERIFIED` (`catalog.test.js`) |

---

## 5. Phase 4 — Trips & Itinerary Management (`VERIFIED`)

| ID | Deliverable | Details | Status |
|---|---|---|---|
| `P4-01` | Trip & Itinerary Models | `Trip.js`, `ItineraryDay.js` (`uniq_trip_day_index`), `ItineraryItem.js`, `ownVehicle`, `alreadyHaveStay`, integer `targetBudgetMinor` / `estimateMinor`, `version` lock | `VERIFIED` (`trip.test.js`) |
| `P4-02` | Trip CRUD, Scaffolding & Locking | `POST/GET/PATCH/PUT/DELETE /trips`, `/trips/:id/preferences`, `<=60` days, daily day scaffolding, date-change rebuild, `409` version check, `404` owner isolation, cascade delete | `VERIFIED` (`trip.test.js`) |
| `P4-03` | Itinerary Item CRUD | `/trips/:tripId/days/:dayId/items` (`GET/POST/PATCH/DELETE`) with `itemOrder` reordering, compact delete, optional `Place` ref, day-trip guard | `VERIFIED` (`trip.test.js`) |
| `P4-04` | Ported Trip Test Suite | All 8 Java `TripControllerTest` cases ported + regression tests (`>60` days, date rebuild, reorder, mismatched day) | `VERIFIED` (`trip.test.js`) |

---

## 6. Phase 5 — Profile Extensions, Budget, Safety, Admin & Providers (`VERIFIED`)

| ID | Deliverable | Details | Status |
|---|---|---|---|
| `P5-01` | Saved Travellers & Emergency Contacts | `SavedTraveller.js`, `EmergencyContact.js`, `/users/travellers*` & `/users/emergency-contacts*` CRUD with owner isolation & `verifiedAt` reset | `VERIFIED` (`phase5.test.js`) |
| `P5-02` | Deterministic Trip Budget Engine | `TripBudgetItem.js`, `budgetCalc.js`, `/trips/:id/budget` CRUD with pure integer paise math & trip-delete cascade | `VERIFIED` (`phase5.test.js`) |
| `P5-03` | Package Detail & Contact Extensions | `GET /packages/:slug`, integer `estimatedPriceMinor`, `GET /contact/my`, admin `PATCH /admin/contact/:id` | `VERIFIED` (`phase5.test.js`) |
| `P5-04` | Safety Directory & Admin Audit Routes | `SafetyResource.js` (`GET /safety/resources`), `AuditLog.js`, `requireRole('ADMIN')` `/admin/*` (`/audit-logs`, `/users*`, `/contacts`, `/providers*`) | `VERIFIED` (`phase5.test.js`) |
| `P5-05` | Provider Capability Registry & Manual Starter | `Provider.js` defaulting external verticals to `PLANNING_ONLY`, `GET /providers`, `POST /providers/manual-starter` | `VERIFIED` (`phase5.test.js`) |

---

## 7. Security Audit Remediation (`SEC-001`–`SEC-015` — `VERIFIED` App Controls)

| ID | Remediation | Files Changed & Verification | Status |
|---|---|---|---|
| `SEC-001` | Mandatory CSRF on Cookie Sessions & Frontend Auto-Init | `auth.js` (`setSessionCookie`/`setResetGrantCookie` emit `XSRF-TOKEN`), `csrf.js` (unconditional `X-XSRF-TOKEN` when session/reset cookie present), `auth-api.ts` (`ensureCsrfToken()` calls `/auth/csrf` cleanly) | `VERIFIED` (`security-remediation.test.js` + all 14 suites) |
| `SEC-002` | Mobile Login Feature Gate & Separate Phone Verification | `requireMobileLoginEnabled` enforced on `/auth/mobile/send-otp` & `/verify-otp`; separated authenticated `/users/phone/send-otp` & `/verify-otp` (`MOBILE_LOGIN_ENABLED=false` stays default) | `VERIFIED` (`mobile-otp.test.js`, `security-remediation.test.js`) |
| `SEC-003` | Step-Up + OTP Verified Email Change Flow | Blocked unverified email swaps on `PUT/PATCH /users/profile` (`403`); added `/users/email/change-challenge` (5m fresh session + existing-email OTP for Google-only accounts), `/users/email/change-request` (`currentPassword` or `stepUpOtp` + anti-enum generic response), & `/users/email/change-verify` | `VERIFIED` (`security-remediation.test.js`) |
| `SEC-004` | Production Backend Dependency Upgrades | Upgraded `mongoose@^9.13.3`, `nodemailer@^10.6.5`, `zod@^4.6.7`; `npm --prefix backend-node audit --omit=dev` -> `0` vulnerabilities | `VERIFIED` (`npm audit --omit=dev`, full `126/126` test suite) |
| `SEC-005` | Anti-Enumeration OTP Cooldowns & Timing Equalization | Added `sharedUnknownCooldowns` + dummy `bcrypt.hash` timing parity across `/signup/resend-otp`, `/email/send-otp`, `/mobile/send-otp`, `/password/forgot` | `VERIFIED` (`security-remediation.test.js`) |
| `SEC-006` | Next.js Security Headers, CSP & Server Middleware | Added `Content-Security-Policy`, `X-Frame-Options: DENY`, `HSTS`, `Referrer-Policy`, `Permissions-Policy` in `next.config.mjs` + `frontend/src/middleware.ts` gate for `/dashboard`, `/profile` | `VERIFIED` (`next build`, `frontend-security-runtime.test.js`) |
| `SEC-007` | Bounded `Trip.preferences` Validation | Replaced loose `z.record(z.unknown())` with depth `<=2`, keys `<=25`, size `<=4 KB`, safe-key regex, and `sanitizeText()` + Mongoose validator in `Trip.js` | `VERIFIED` (`security-remediation.test.js`, `trip.test.js`) |
| `SEC-008` | Strict Google OAuth Claim & `googleSub` Consistency | Enforced `email_verified === true`, required `sub`, primary `googleSub` lookup, and `OAUTH_SUBJECT_MISMATCH` rejection | `VERIFIED` (`oauth.test.js`, `security-remediation.test.js`) |
| `SEC-009` | Admin Step-Up, Peer-Admin Guard, Audit Forensics & Limiter | Added 15m `iat` step-up freshness guard, peer `ADMIN` deactivation block (`403`), `requestIp`/`userAgent` stored in `AuditLog` and returned by `GET /admin/audit-logs`, and `adminLimiter` (`60`/15m) | `VERIFIED` (`phase5.test.js`, `security-remediation.test.js`) |
| `SEC-010`, `011`, `012`, `014`, `015` | Proxy, PII Logs, OAuth Redirects, HS256 JWT & Env Template | `TRUST_PROXY` env config (`env.js`), masked duplicate logs (`db.js`), `accounts.google.com` host lock + `clearTransientAuthStorage()` (`auth-api.ts`), explicit `HS256` JWT signing/verification (`auth.js`), generic `.env.example` Atlas URI | `VERIFIED` (`security-remediation.test.js`) |
| `SEC-013` | Server-Derived Booking Totals & Locked Payments | `resolveOptionalPackageId()` supplies authoritative `estimatedPriceMinor * travellerCount` to `Booking.totalAmountMinor`; `POST /payments` stays locked at `503` | `VERIFIED` (`security-remediation.test.js`, `db-hardening.test.js`) |

---

## 8. Phase 6 — Full Frontend-Backend Integration (`FE-03`–`FE-05`, MFA & E2E Journeys — `VERIFIED`)

| ID | Deliverable | Details | Status |
|---|---|---|---|
| `FE-03` | Destinations & Places Explorer (`/destinations`, `/destinations/[slug]`) | Public search, `stateRegion` filter, sorting, pagination, curated place categories, source disclosures, and **Add to Trip Day** integration | `VERIFIED` (`next build`, `e2e-user-journeys.test.js`) |
| `FE-04` | Trips, Itinerary, Budget & Providers (`/trips`, `/trips/[id]`, Dashboard) | Custom Trip + `/providers/manual-starter`, day scaffolding, reorderable itinerary items (`itemOrder`), integer-paise budget engine, `409` optimistic lock reload, Dashboard `My Trips` wiring | `VERIFIED` (`next build`, `e2e-user-journeys.test.js`) |
| `FE-05` | Profile Security, Travellers, Safety, Contact History & Admin | `MfaChallengeModal` (`login-form.tsx`), `/profile` TOTP MFA + Recovery + Verified Email/Phone + `SavedTravellers` CRUD, `/safety` helplines + `EmergencyContacts`, `/contact` `/contact/my` history, `/admin` Users/Inquiries/Providers/Audit Logs | `VERIFIED` (`next build`, `e2e-user-journeys.test.js`) |
