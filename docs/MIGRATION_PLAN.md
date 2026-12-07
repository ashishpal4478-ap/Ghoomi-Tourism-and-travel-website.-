# GHOOMI — Approved Consolidation & Migration Plan (`MIGRATION_PLAN.md`)

**Revision:** 2.0 (Approved Preparation Plan)  
**Date:** 2026-12-05  
**Final Stack:** Next.js + React · Node.js + Express (`backend-node/`) · MongoDB (Mongoose)

---

## 1. Binding Decisions & Guardrails

1. **Preserve Satyam's `backend-node/` & `frontend/` work:** Existing routes, Mongoose models, `GhoomiAppShell`, `ToastProvider`, and `/bookings`, `/reviews`, `/contact`, `/profile` pages stay intact.
2. **Migrate all valuable completed Java functionality from `integration/rehan-backend`:** Google OAuth2, HTML/text OTP email service, Destinations & Places catalog, Trips + Day scaffolding + optimistic locking, Itinerary Items, and user sub-entities.
3. **Keep `backend/` (Java) as a temporary read-only reference** until Node.js migration and all parity tests pass.
4. **Do NOT rename `backend-node/` to `backend/` yet.**
5. **Do NOT delete backup files (`*.bak`, `*.pre-email-*`, `backups/`, `ghoomi-backup-*`) or Java code yet.**
6. **Do NOT merge branches or rewrite Git history without explicit user approval.**
7. **Preserve all uncommitted changes** currently in the working tree.

---

## 2. Phase 0 — Execution Preparation & Branch Reconciliation (Next Authorized Step Once Merge Is Approved)

> **Important:** Phase 0 modifies the active workspace only after explicit approval to bring `origin/main` (`backend-node/` + Satyam's `frontend/`) together with `integration/rehan-backend` safely.

### Small Manageable Task Units for Phase 0

| Task ID | Unit Description | Exact Files Expected to Change / Enter Workspace | Acceptance Criteria |
|---|---|---|---|
| `P0-01` | **Snapshot & Preserve Uncommitted Changes:** Stash or preserve uncommitted edits on `integration/rehan-backend` (`SecurityConfig.java`, `AuthService.java`, `BACKEND_FULL_AUDIT.txt`, `next-env.d.ts`, `brand-panel.tsx`, `tracker.md`, `docs/`) before any branch operation, then re-apply cleanly on a dedicated consolidation branch (once approved). | Uncommitted files preserved cleanly; no lost edits | `git diff` confirms all prior uncommitted fixes + `docs/` + `tracker.md` remain intact; Java `backend/` remains untouched reference. |
| `P0-02` | **Bring `backend-node/` & Satyam's `frontend/` Modules Together:** Integrate `origin/main` (`c32f8da`) `backend-node/` and Satyam's `frontend/` files (`/bookings`, `/reviews`, `/contact`, `/profile`, `ghoomi-api.ts`, `app-shell.tsx`, `toast-provider.tsx`) alongside Rehan's `backend/` without deleting Java files or `.bak` files. | `backend-node/**`, `frontend/src/app/(bookings|reviews|contact|profile)/**`, `frontend/src/components/ghoomi/**`, `frontend/src/services/ghoomi-api.ts`, `frontend/.env.example`, `frontend/AGENTS.md` | Both `backend-node/` and `backend/` coexist cleanly; no Java files deleted; no backups deleted. |
| `P0-03` | **Reconcile `auth-api.ts` & Auth Pages:** Standardize `frontend/src/services/auth-api.ts` on Node backend (`http://localhost:5000/api/v1`, `user: AuthUser`, `credentials: 'include'`), keep Satyam's `ToastProvider` notifications across auth/recovery forms, and **restore** Rehan's `?oauth=success` / `?oauth=error` query param handling in `login-form.tsx` + layout quick nav. | `frontend/src/services/auth-api.ts`, `frontend/src/components/auth/login-form.tsx`, `frontend/src/components/auth/signup-form.tsx`, `frontend/src/app/(authentication)/**`, `frontend/src/app/layout.tsx` | Zero TypeScript errors; standard signup/login/forgot/verify/reset use `backend-node` contract; `?oauth=` callback status renders cleanly. |
| `P0-04` | **Environment & Dependency Verification:** Install `backend-node` dependencies (`npm --prefix backend-node install`), verify `backend-node/.env` keys (names only, no secrets in Git) and `frontend/.env.local` (`NEXT_PUBLIC_AUTH_API_BASE_URL=http://localhost:5000/api/v1`). | `backend-node/node_modules/` (gitignored), local `.env` / `.env.local` (gitignored) | `backend-node` boots cleanly and reports `/api/v1/health`; `frontend` compiles with zero errors. |
| `P0-05` | **Phase 0 Baseline Verification Gate:** Execute existing `backend-node` tests and `frontend` build/typecheck before starting Phase 1. | None (test execution + `tracker.md` update) | `npm --prefix backend-node test` passes (all unit + Atlas E2E tests), `npm --prefix frontend run typecheck` and `npm --prefix frontend run build` exit 0. |

---

## 3. Phase 1 — Node.js Security, Validation & Email Hardening

| Task ID | Unit Description | Acceptance Criteria |
|---|---|---|
| `P1-01` | **Startup Secret Validation:** Fail fast in non-test environments if `JWT_SECRET` or `RESET_TOKEN_SECRET` is empty/weak; remove silent fallback from `RESET_TOKEN_SECRET` to `JWT_SECRET`. | Missing secret throws clear startup error in non-test mode; unit test confirms separate reset secret enforcement. |
| `P1-02` | **Session Token Revocation (`tokenVersion`):** Add `tokenVersion` (default `0`) on `User` schema; embed `tv` in session JWT; verify `decoded.tv === user.tokenVersion` in `requireAuth`; increment `tokenVersion` on `/password/reset` and `/logout` (optional `/logout-all` flag). | Token issued before password reset or logout fails with `401` after `tokenVersion` increment. |
| `P1-03` | **Origin/CSRF Guard & RBAC Middleware:** Add `csrf.js` (strict `Origin`/`Referer` verification on cookie-authenticated mutations) and `role.js` (`requireRole(...roles)` returning `403`). | Cross-origin state-changing cookie requests without allowed `Origin` are rejected (`403`); non-admin hitting admin guard returns `403`. |
| `P1-04` | **Zod Schema Validation Layer:** Introduce `middleware/validate.js` + Zod schemas across existing `auth`, `user`, `booking`, `review`, `contact` routes (preventing malformed/operator payloads cleanly). | Invalid payloads return clean `400` messages; existing valid requests continue passing unchanged. |
| `P1-05` | **Upgrade `utils/mailer.js` from Java `EmailService.java`:** Port responsive HTML OTP email template, plain-text fallback, 10-min expiry text, "Never share" security box, and masked recipient logging (`m***l@example.com`). | Unit test verifies `to`, `subject`, `from`, HTML + text parts, OTP, `10 minutes`, security warning, and masked logs without leaking OTP/SMTP host. |
| `P1-06` | **Hardening Existing Node Edge Cases & Negative OTP Tests:** Add tests for 10-min OTP expiry, 60s cooldown (`429`), 5-attempt lock (`429`), SMTP error rollback, anti-enumeration (`200`), past-date rejection on `POST /bookings`, and confirmed/paid cancel guard on `PATCH /bookings/:id/cancel`. | All new negative & edge-case tests pass. |

---

## 4. Phase 2 — Google OAuth2 Migration (`backend/` → `backend-node/`)

| Task ID | Unit Description | Acceptance Criteria |
|---|---|---|
| `P2-01` | **Make `User.phone` Optional & Add OAuth Fields:** Update `User.js` so `phone` is optional with `sparse: true` on `uniq_user_phone`; add `authProviders: ['local' | 'google']`, `googleSub`, `emailVerifiedAt`. | Local signup still requires valid unique phone (`400`/`409` on invalid/duplicate); OAuth signup succeeds with `phone: undefined`. |
| `P2-02` | **Implement `services/oauthService.js`:** Port `CustomOAuth2UserService` & `AuthService#processOAuthUser` invariants (create `USER` role only, never elevate, never overwrite existing `passwordHash`, reject `isActive: false`, mark `emailVerifiedAt`). | Unit tests mirror all 3 tests from `CustomOAuth2UserServiceTest.java` and pass. |
| `P2-03` | **Implement OAuth Routes (`GET /auth/oauth/google`, `POST /start`, `GET /callback`):** Generate cryptographic `state` in `HttpOnly` cookie, exchange `code` for Google profile, mint `ghoomi_session` cookie, redirect to `${FRONTEND_ORIGIN}/login?oauth=success|error`. | Supertest tests with mocked Google endpoints verify state mismatch rejection, new user creation, existing account linking, and redirect URLs. |

---

## 5. Phase 3 — Destination, Food & Activity Catalog Migration (`IMP-04`)

| Task ID | Unit Description | Acceptance Criteria |
|---|---|---|
| `P3-01` | **Destination & Place Models:** Create `models/Destination.js` and `models/Place.js` (`ATTRACTION`, `RESTAURANT`, `ACTIVITY`, `OTHER`), integer `estimatedCostMinor`, `contentSource`/`sourceName`, and text/compound indexes. | Indexes sync cleanly via `db.js`; schema rejects negative cost or invalid categories. |
| `P3-02` | **Catalog Routes & Service:** Implement `GET /api/v1/destinations?query=`, `GET /api/v1/destinations/:slug`, `GET /api/v1/destinations/:id/places?category=`, `GET /api/v1/places?destinationId=&category=&query=`, `GET /api/v1/places/:id`. | Public endpoints return active records, filter accurately, and return `404` on unknown slug/ID. |
| `P3-03` | **Seed Script & Catalog Tests:** Create non-destructive `seedDestinations.js` and port all 7 tests from `DestinationControllerTest.java` into `backend-node/tests/catalog.test.js`. | All 7 ported catalog integration tests pass. |

---

## 6. Phase 4 — Trips, Itinerary Scaffolding, Optimistic Locking & Items (`IMP-03` + `IMP-04`)

| Task ID | Unit Description | Acceptance Criteria |
|---|---|---|
| `P4-01` | **Trip, ItineraryDay & ItineraryItem Models:** Create `models/Trip.js`, `models/ItineraryDay.js`, `models/ItineraryItem.js` matching Java constraints (1–50 travelers, integer `targetBudgetMinor`/`estimateMinor`, `planMode`, `status`, `version`). | Unique day indexes (`{ tripId, dayIndex }`, `{ tripId, dayDate }`) enforced; `version` initialized to `1`. |
| `P4-02` | **Trip CRUD, Owner Isolation & Day Scaffolding Service/Routes:** Implement `POST /trips`, `GET /trips?status=`, `GET /trips/:id`, `PATCH/PUT /trips/:id` (with `409` optimistic lock check + day rebuild on date change), `GET/PUT /trips/:id/preferences`, `DELETE /trips/:id` (cascade delete days & items). | Cross-user requests return `404`; invalid date ranges (`end < start` or `> 60` days) return `400`; stale `version` returns `409`. |
| `P4-03` | **Itinerary Item Management Routes:** Implement `POST/GET/PATCH/DELETE /api/v1/trips/:tripId/days/:dayId/items` with sequential `itemOrder`, optional `Place` linking, and owner verification. | Authorized owner can add/list/reorder/delete items; non-owners get `404`. |
| `P4-04` | **Port Trip & Itinerary Tests:** Port all 8 tests from `TripControllerTest.java` into `backend-node/tests/trip.test.js`. | All 8 ported trip & itinerary tests pass. |

---

## 7. Phase 5 — Profile Extensions & Missing Partition 1 Backend Modules

| Task ID | Unit Description | Acceptance Criteria |
|---|---|---|
| `P5-01` | **Saved Travellers & Multi Emergency Contacts:** Add `SavedTraveller` and `EmergencyContact` schemas/endpoints under `/api/v1/users/travellers` and `/api/v1/users/emergency-contacts` (owner-isolated). | Authenticated user can CRUD own travellers/contacts; cross-user access rejected (`404`/`403`). |
| `P5-02` | **Deterministic Budget Engine (`IMP-08`):** Implement `TripBudgetItem` & `/api/v1/trips/:id/budget` computing integer paise totals, remaining budget, and `BUDGET`/`BALANCED`/`COMFORT`/`CUSTOM` comparisons. | Totals equal exact integer sum of line items; negative/overflow inputs rejected (`400`). |
| `P5-03` | **Packages & Contact Extensions:** Add `GET /api/v1/packages/:slug` + `estimatedPriceMinor`, and `GET /api/v1/contact/my` + Admin `PATCH /api/v1/admin/contact/:id`. | User views own inquiries; Admin updates status (`NEW` -> `IN_REVIEW` -> `RESOLVED`). |
| `P5-04` | **Safety Directory, Admin Overview & AuditLog (`IMP-11`):** Implement public `/api/v1/safety/resources`, `requireRole('ADMIN')` protected `/api/v1/admin/*` endpoints, and `AuditLog` writes for admin actions. | Ordinary users receive `403` on `/admin/*`; admin mutations create `audit_logs` records. |
| `P5-05` | **AI Manual Fallback & Provider Registry (`IMP-05`/`07`):** Implement `Provider` capability registry (`PLANNING_ONLY` default) and manual/template itinerary starter endpoint (`/trips/:id/plans/manual-starter`); external AI & live suppliers remain flagged/blocked until keys & contracts are approved. | Manual itinerary template populates day scaffolding cleanly when AI provider is unconfigured (`503`/fallback). |

---

## 8. Phase 6 — Frontend Integration & Partition 1 Pages

| Task ID | Unit Description | Acceptance Criteria |
|---|---|---|
| `P6-01` | **Public Landing Page (`/`):** Replace immediate `/login` redirect on `/` with public Ghoomi discovery landing page linking Destinations, Packages, Bookings, Reviews, Contact, Safety, and Auth. | Unauthenticated visitor can browse `/` and navigate all public routes on mobile (360px) & desktop (1280px). |
| `P6-02` | **Destinations & Places UI (`/destinations`, `/destinations/[slug]`):** Build search, category filter (`ATTRACTION`/`RESTAURANT`/`ACTIVITY`), detail view, and "Add to Trip Day" action. | Filters fetch live Node API data; empty/error states accessible; logged-in user can add a place to a trip day. |
| `P6-03` | **Trip Wizard, My Trips & Unified Trip Hub (`/plan/new`, `/my-trips`, `/trips/[id]`):** Build trip creation wizard (`ownVehicle`, `alreadyHaveStay`), day-wise timeline editor, budget panel, and saved bookings link. | User creates trip, edits day items, reloads page, and retains exact MongoDB persisted state. |
| `P6-04` | **Profile Travellers, Safety & Admin Views:** Add Saved Travellers & multi-Emergency Contacts cards to `/profile`, public `/safety` page, and role-gated `/admin` panel; expand `GhoomiAppShell` navigation. | `npm run typecheck` and `npm run build` pass with 0 errors. |

---

## 9. Phase 7 — Cutover Verification & Cleanup (Only After Explicit Approval)

| Task ID | Unit Description | Acceptance Criteria |
|---|---|---|
| `P7-01` | **Full E2E & Regression Gate:** Run full `backend-node` unit + integration suite, `frontend` build, and end-to-end user journey verification. | 100% tests pass with documented logs in `TESTING_REPORT.md` & `tracker.md`. |
| `P7-02` | **Cleanup & Retirement (Requires Explicit Approval):** Remove 6 `.bak`/`.pre-email-*` files, archive/remove legacy Java `backend/` and historical `backups/` folders, and optionally rename `backend-node/` -> `backend/` if approved. | Clean Git tree, updated `README.md`/`AGENTS.md`/`trd.md`, zero broken references. |
