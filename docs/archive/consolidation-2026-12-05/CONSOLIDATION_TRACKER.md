# GHOOMI — Consolidation Feature-Wise Tracker

**Last Audited:** 2026-12-05  
**Target Stack:** Next.js + React · Node.js + Express.js · MongoDB  
**Statuses Used:** `DONE` · `IN_PROGRESS` · `PENDING` · `BLOCKED` · `NEEDS_VERIFICATION`  
*(Rule: Nothing is marked `DONE` unless both implementation and tests are verified in the active consolidated system.)*

---

## 1. Existing Node.js Features (`backend-node/` on `origin/main` @ `c32f8da`)

| ID | Feature | Location (`c32f8da`) | Status | Notes / Verification Required |
|---|---|---|---|---|
| `NODE-01` | Express App Shell, Helmet, CORS, Rate Limiters, Error Handler | `backend-node/src/app.js`, `middleware/*` | `NEEDS_VERIFICATION` | Implemented in `c32f8da`; needs live run in consolidated branch + add CSRF/origin guard + startup `JWT_SECRET` assertion. |
| `NODE-02` | MongoDB Atlas Connection & Safe Index Sync | `backend-node/src/config/db.js`, `env.js` | `NEEDS_VERIFICATION` | Duplicate check before `syncIndexes()` is good; needs verification after merge. |
| `NODE-03` | Health Check Endpoint (`GET /api/v1/health`) | `backend-node/src/routes/healthRoutes.js` | `NEEDS_VERIFICATION` | Tested in `c32f8da`; remove `dbName` exposure if needed for prod hardening. |
| `NODE-04` | User Registration, Login, Logout, `/auth/me` (JWT Cookie) | `backend-node/src/routes/authRoutes.js`, `models/User.js` | `NEEDS_VERIFICATION` | Tested in `c32f8da`; needs `tokenVersion` for session revocation on logout/password reset & optional `phone` for OAuth2 users. |
| `NODE-05` | Password Recovery (Forgot, Verify OTP, Reset via Cookie Grant) | `backend-node/src/routes/authRoutes.js`, `utils/mailer.js` | `NEEDS_VERIFICATION` | Needs additional negative tests (cooldown, 5 attempts, expiry, SMTP error rollback) & HTML email upgrade from Java. |
| `NODE-06` | User Profile View & Update (`GET/PUT/PATCH /users/profile`) | `backend-node/src/routes/userRoutes.js` | `NEEDS_VERIFICATION` | Persists preferences & single inline emergency contact; tested in `c32f8da`. |
| `NODE-07` | Curated Packages Listing (`GET /api/v1/packages`) & Seed Script | `backend-node/src/routes/packageRoutes.js`, `scripts/seedPackages.js` | `NEEDS_VERIFICATION` | Basic category filter only; needs detail endpoint, pagination, and integer paise alignment. |
| `NODE-08` | Booking Requests, Idempotency & Cancel (`GET/POST/PATCH /bookings`) | `backend-node/src/routes/bookingRoutes.js`, `models/Booking.js` | `NEEDS_VERIFICATION` | Needs past-date rejection and confirmed/paid cancellation guard. |
| `NODE-09` | Payment Guard (`GET /payments`, `POST /payments` -> `503`) | `backend-node/src/routes/paymentRoutes.js`, `models/Payment.js` | `BLOCKED` | Intentionally `503` until approved payment gateway + webhook credentials exist. |
| `NODE-10` | Traveller Reviews (`GET/POST /api/v1/reviews`) | `backend-node/src/routes/reviewRoutes.js`, `models/Review.js` | `NEEDS_VERIFICATION` | Works for create/list; lacks pagination, moderation, delete. |
| `NODE-11` | Guest/Auth Contact Messages (`POST /api/v1/contact`) | `backend-node/src/routes/contactRoutes.js`, `models/ContactMessage.js` | `NEEDS_VERIFICATION` | Works for submit; lacks user read & admin workflow endpoints. |
| `NODE-12` | User Notifications (`GET /notifications`, `PATCH /:id/read`) | `backend-node/src/routes/notificationRoutes.js`, `models/Notification.js` | `NEEDS_VERIFICATION` | Tested indirectly; needs dedicated unit/API isolation test. |

---

## 2. Features Migrated from Java (`backend/` on `integration/rehan-backend`)

| ID | Feature | Java Source Reference | Node Target | Status |
|---|---|---|---|---|
| `MIG-01` | Google OAuth2 Authorization, Callback, Linking & `?oauth=` Redirect | `CustomOAuth2UserService`, `OAuth2*Handler`, `SecurityConfig` | `authRoutes.js` + `services/oauthService.js` | `PENDING` |
| `MIG-02` | Rich Responsive HTML + Plain-Text OTP Email Template & Masked Logging | `common/email/EmailService.java` | `backend-node/src/utils/mailer.js` | `PENDING` |
| `MIG-03` | Destination Catalog (`GET /destinations`, `/destinations/:slug`, search) | `Destination`, `DestinationController`, `DestinationService` | `models/Destination.js`, `routes/destinationRoutes.js` | `PENDING` |
| `MIG-04` | Place Catalog (`GET /places`, `/places/:id`, `/destinations/:id/places`, categories `ATTRACTION`/`RESTAURANT`/`ACTIVITY`) | `Place`, `PlaceCategory`, `DestinationController` | `models/Place.js`, `routes/placeRoutes.js` | `PENDING` |
| `MIG-05` | Trip CRUD, Owner Isolation, Date Validation (<=60d) & Optimistic Locking (`version`) | `Trip`, `TripController`, `TripService` | `models/Trip.js`, `routes/tripRoutes.js` | `PENDING` |
| `MIG-06` | Trip Automatic Daily Itinerary Scaffolding & Date Rebuild | `ItineraryDay`, `TripService#createDayScaffolding` | `models/ItineraryDay.js`, `services/tripService.js` | `PENDING` |
| `MIG-07` | Trip Preferences Endpoint (`GET/PUT /trips/:id/preferences`) | `TripController`, `TripPreferencesRequest` | `routes/tripRoutes.js` | `PENDING` |
| `MIG-08` | Itinerary Items CRUD (`POST/GET/DELETE /trips/:tripId/days/:dayId/items`) | `ItineraryItem`, `TripController`, `TripService` | `models/ItineraryItem.js`, `routes/tripRoutes.js` | `PENDING` |
| `MIG-09` | Saved Travellers & Multi-Record Emergency Contacts Schemas | `SavedTraveller.java`, `EmergencyContact.java` | `routes/userRoutes.js` + models | `PENDING` |
| `MIG-10` | Server-Side Session Revocation on Password Reset / Logout | `AuthService.java`, `AuthController#logout` | `User.tokenVersion` in `auth.js` & `authRoutes.js` | `PENDING` |

---

## 3. New Features Required for Partition 1 (`prd.md` & `Implementation plan.md`)

| ID | Feature | PRD Ref | Status | Dependency / Blocker |
|---|---|---|---|---|
| `NEW-01` | RBAC Middleware (`requireRole`), Zod Schema Validation & CSRF/Origin Protection | `GHO-P1-QUALITY` | `PENDING` | Core hardening before exposing admin/trip APIs |
| `NEW-02` | Deterministic Budget Engine (`/trips/:id/budget`, integer paise line items) | `GHO-P1-BUDGET` | `PENDING` | Depends on `MIG-05`, `MIG-08` |
| `NEW-03` | Provider Capability Registry (`PLANNING_ONLY`, `REDIRECT`, `DIRECT_BOOKING`) | `GHO-P1-PARTNER` | `PENDING` | Partner credentials/contracts `BLOCKED` |
| `NEW-04` | Transport & Stay Discovery Verticals (Flights, Trains, Buses, Cabs, Stays) | `GHO-P1-TRANSPORT`, `GHO-P1-STAY` | `BLOCKED` | Real supplier APIs/rights unverified (`PLANNING_ONLY` template mode possible first) |
| `NEW-05` | AI Itinerary Generator + Manual Deterministic Fallback | `GHO-P1-AI` | `BLOCKED` | LLM provider/API key/quota unselected (`manual` fallback unblocked after `MIG-06`) |
| `NEW-06` | Safety Directory (`/safety/resources`) & Support Tickets | `GHO-P1-SAFETY`, `GHO-P1-SUPPORT` | `PENDING` | None |
| `NEW-07` | Admin Operations & Audit Log (`/admin/*`) | `GHO-P1-ADMIN` | `PENDING` | Depends on `NEW-01` (`requireRole('ADMIN')`) |
| `NEW-08` | Live Payment Gateway Integration & Webhooks | `GHO-P1-PAY` | `BLOCKED` | Gateway account, legal & compliance review required |

---

## 4. Frontend Integration

| ID | Page / Component | Source Branch | Status | Notes |
|---|---|---|---|---|
| `FE-01` | Auth Pages (`/login`, `/signup`, `/forgot-password`, `/verify-otp`, `/reset-password`) | Both (diverged) | `NEEDS_VERIFICATION` | Reconcile `c32f8da` `ToastProvider` + `auth-api.ts` with `integration/rehan-backend` `?oauth=success|error` handler. |
| `FE-02` | App Shell & Toast Notification Provider (`app-shell.tsx`, `toast-provider.tsx`) | `c32f8da` | `NEEDS_VERIFICATION` | Not present on `integration/rehan-backend` yet; verify after merge. |
| `FE-03` | Bookings, Profile, Reviews, Contact Pages (`/bookings`, `/profile`, `/reviews`, `/contact`) | `c32f8da` | `NEEDS_VERIFICATION` | Connected to `ghoomi-api.ts`; need verification against live Node backend. |
| `FE-04` | Public Home Discovery Page (`/`) | Missing (currently redirects to `/login`) | `PENDING` | Required by `GHO-P1-HOME`. |
| `FE-05` | Destinations & Places Catalog UI (`/destinations`, `/destinations/[slug]`) | Missing | `PENDING` | Depends on `MIG-03`, `MIG-04`. |
| `FE-06` | Trip Wizard, My Trips & Unified Trip Hub (`/plan/new`, `/my-trips`, `/trips/[id]`) | Missing | `PENDING` | Depends on `MIG-05`..`MIG-08`, `NEW-02`. |
| `FE-07` | Saved Travellers, Safety & Admin UI | Missing | `PENDING` | Depends on `MIG-09`, `NEW-06`, `NEW-07`. |

---

## 5. Testing, Documentation & Cleanup

| ID | Category | Item | Status | Notes |
|---|---|---|---|---|
| `TST-01` | Testing | Re-run & expand `backend-node` unit + integration tests against MongoDB | `PENDING` | Blocked until branch consolidation; add cooldown/5-attempt/expiry/SMTP-fail tests. |
| `TST-02` | Testing | Port Java `TripControllerTest`, `DestinationControllerTest`, `CustomOAuth2UserServiceTest`, `EmailServiceTest` to Node | `PENDING` | 20+ test scenarios to port. |
| `TST-03` | Testing | Consolidated `frontend` `npm run typecheck`, `npm run build`, and E2E journey test | `PENDING` | `tsc --noEmit` on `integration/rehan-backend` passed (`0` errors) on 2026-12-05; `c32f8da` pages untested here. |
| `DOC-01` | Documentation | Create `docs/` pack (`PROJECT_OVERVIEW`, `SYSTEM_ARCHITECTURE`, `FEATURE_AUDIT`, `MIGRATION_PLAN`, `API_DOCUMENTATION`, `DATABASE_SCHEMA`, `TESTING_REPORT`, `CONSOLIDATION_TRACKER`) | `DONE` | Created on 2026-12-05 from direct codebase inspection. |
| `DOC-02` | Documentation | Align `README.md`, `AGENTS.md`, `trd.md`, `tracker.md` to Node.js + MongoDB after consolidation | `IN_PROGRESS` | `tracker.md` updated with audit reference; full spec alignment deferred until merge approval. |
| `CLN-01` | Cleanup | Remove 6 `.bak` / `.pre-email-*` files in `frontend/src/` | `PENDING` | Do NOT delete during audit phase. |
| `CLN-02` | Cleanup | Archive/retire legacy `backend/` (Java), `backups/`, `ghoomi-backup-*`, and root `.txt` audit dumps post-migration | `PENDING` | Only after 100% Node parity and test sign-off. |
