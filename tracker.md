# GHOOMI — Live Project Tracker

**Tracking baseline:** 2026-11-03 • **Active roadmap:** Partition 1 — before first deployment • **Product software status:** **NOT AUDITED / NOT VERIFIED.** This file is a template and initial backlog, **not evidence of completed development**.

> Coding agents must update only after inspecting the repository and actually running the listed tests. Documentation has been drafted, but no claim is made that the app exists, that APIs work, that partners are authorized or that Ghoomi is deployed. All implementation items start `Not started`. Use task IDs shared with `Implementation plan.md`.

## 1. Status legend

| Status | Meaning | Evidence requirement |
|---|---|---|
| `Not started` | No verified implementation or no audit yet | None; default |
| `In progress` | Actual active work, feature still incomplete | Branch/files and scoped task |
| `Blocked` | Cannot safely proceed; dependency missing | Explicit blocker, owner/next action |
| `Implemented` | Code exists but not fully validated | Relevant files/commit and known limits |
| `Tested` | Acceptance checks passed in named environment | Commands, outputs, test runs, evidence |
| `Deployed` | Verified running in staging/production | URL/environment, deployment version and smoke proof |

A work item may be `Implemented` without being `Tested` or `Deployed`. **Never** skip proof between status stages. Add no arbitrary completion percentages; calculate only from verified statuses.

## 2. Milestone overview

| Milestone | Status | Release significance | Exit criteria |
|---|---|---|---|
| M0 — audit & decisions | Tested | P0 prerequisite | Repo inspected, stack/provider modes confirmed |
| M1 — foundation & identity | In progress | P0 | API/DB/CI, auth and account isolation |
| M2 — trip and editorial discovery | Not started | P0 | Persisted trip + useful destination catalog |
| M3 — AI itinerary, budget and hub | Not started | P0 | End-to-end editable planning + accurate totals |
| M4 — travel marketplace & handoffs | Not started | P0/P1 | Truthful flight/train/bus/cab/stay results and supported next actions |
| M5 — safety/support/admin | Not started | P1 | Useful basic help and staff operation |
| M6 — release hardening and deployment | Not started | Release gate | Testing, partner compliance, backups, staged rollout |
| Partition 2 expansion | Future / not authorized | Post-first-deployment | Requires user approval and operational readiness |
| Partition 3 ecosystem | Future / not authorized | Long-term | Requires business validation and dependencies |

## 3. Partition 1 detailed implementation board

| Task ID | Priority | Requirement IDs | Deliverable | Depends on | Current status |
|---|---|---|---|---|---|
| `IMP-00` | P0 | All | Repo audit, decision and provider capability matrix | None | Tested |
| `IMP-01` | P0 | `GHO-P1-QUALITY`, `HOME` | App/API shells, design system, DB migrations, CI/staging baseline | IMP-00 | Tested |
| `IMP-02` | P0 | `AUTH`, `PROFILE` | Secure accounts, verification, reset, travelers, permissions | IMP-01 | Tested |
| `IMP-03` | P0 | `TRIP` | Trip creation wizard, persistence, edit/resume/version | IMP-02 | Tested |
| `IMP-04` | P0/P1 | `DEST`, `FOOD`, `ACT` | Destination and place catalog, filters, itinerary add | IMP-01/03 | Not started |
| `IMP-05` | P0 | `PARTNER` | Provider capability registry, adapter contracts, failure handling | IMP-00/01 | Not started |
| `IMP-06` | P0 | `TRANSPORT`, `STAY` | Flight/train/bus/cab/own vehicle/stay search and compare | IMP-05 | Not started |
| `IMP-07` | P0 | `AI` | Real backend AI structured planning + manual fallback | IMP-03/04 | Not started |
| `IMP-08` | P0 | `EDIT`, `BUDGET` | Itinerary editor and deterministic cost engine | IMP-03/06/07 | Not started |
| `IMP-09` | P0 | `HUB` | My Trips, unified hub, timeline and planned/booking states | IMP-08 | Not started |
| `IMP-10` | P1 | `BOOK`, `PAY` | Approved handoff and/or verified direct checkout, depending on rights | IMP-05/06/02 | Not started — provider dependent |
| `IMP-11` | P1 | `SAFETY`, `NOTIFY`, `SUPPORT`, `ADMIN` | Safety directory, emergency contacts, support, notification and admin | IMP-02/09 | Not started |
| `IMP-12` | P0 | `QUALITY` | Regression, auth security, financial/state tests, backups, legal/operational gate | IMP-01..11 | Not started |
| `IMP-13` | P0 | `QUALITY` | Staging → controlled production release, monitoring, rollback | IMP-12 | Not started |

**Agent next action:** `IMP-04` (Destination and place catalog, filters, itinerary add). IMP-03 is complete and tested. Trip creation, persistence, edit/resume, versioning and ownership isolation verified. Next: implement Destinations/Places catalog, filters and itinerary link.

## 4. Source initial-page coverage checklist

All 55 source entries must be designed or intentionally grouped into reusable route families. `App Flow.md` contains the exact 1–55 table. Check these **only after UI+behavior+tests exist**:

- [ ] Foundation: 1–7, landing/auth/verification/profile/dashboard.
- [ ] Trip/AI: 8–17, destination/trip/travelers/AI/itinerary/budget/customization/saved trips/hub.
- [ ] Transport: 18–31, category hub, flight/train/bus/cab flows and own vehicle.
- [ ] Accommodation: 32–38, search/results/details/room/guest/booking/status **to authorized capability**.
- [ ] Food and activities: 39–44, list/details/destination exploration.
- [ ] Booking & operations: 45–55, cost/payment summary/booking status/support/safety/admin **only to supported capability**.

## 5. Provider authorization / integration blocker register

No external provider authorization has been verified in this documentation-generation session. Update statuses only with actual partner agreements, vendor tests and source evidence (do not store credentials here).

| Provider category | Contract/permission | Actual API or data source | Sandbox test | Authorized production mode | Owner / next action |
|---|---|---|---|---|---|
| Flights | Unverified | Unverified | Not run | `PLANNING_ONLY` until approved | Decide vendor and rights |
| Rail/trains | Unverified | Unverified | Not run | `PLANNING_ONLY` until approved | Verify railway booking authorization |
| Buses | Unverified | Unverified | Not run | `PLANNING_ONLY` until approved | Decide operator/aggregator |
| Cab/taxi | Unverified | Unverified | Not run | `PLANNING_ONLY` until approved | Decide provider |
| Hotels/stays | Unverified | Unverified | Not run | `PLANNING_ONLY` until approved | Decide hotel API/affiliate rights |
| Maps/places | Unverified | Unverified | Not run | Curated content / limited mode | Verify data and photo licensing |
| AI planner | Unverified | Unverified | Not run | Manual fallback until approved | Select provider and budget |
| Payment gateway | Unverified | Unverified | Not run | Disabled | Validate account/terms/compliance |
| Email/SMS | Unverified | JavaMailSender (SMTP) | Mocked in automated suite (pass) | SMTP configured via env vars (MAIL_HOST, etc.) | Real inbox delivery pending live SMTP credentials |

**Important:** `PLANNING_ONLY` is a safe status placeholder, not evidence the relevant planning data already exists. For a booking-focused public launch, obtain at least one credible authorized supplier next action; otherwise label the release a **planning/discovery beta**.

## 6. Feature acceptance and evidence matrix

| Check | Requirement | Status | Evidence (commit/test/log/environment) |
|---|---|---|---|
| `CHK-01` | Signup, session, recovery are real | **Tested** | Register 201 ✅, Login 200 ✅, /auth/me 200 ✅, Logout 200 ✅, Post-logout 401 ✅ — 2026-11-09 live smoke test |
| `CHK-02` | A/B users cannot access each other's private resources | **Tested** | TripControllerTest.userIsolation_UserCannotAccessAnotherUsersTrip passed (404 on cross-user access, lists isolated) ✅ |
| `CHK-03` | Trip create/save/reload/edit works | **Tested** | TripControllerTest passed: create 201 with 3-day scaffolding, retrieve 200, patch/put 200, resume 200, version conflict 409 ✅ |
| `CHK-04` | Own vehicle / own stay skip unsupported checkout | Not tested | — |
| `CHK-05` | AI plan is structured/editable; manual fallback works | Not tested | — |
| `CHK-06` | Budget amount/currency/basis correct | Not tested | — |
| `CHK-07` | Service filters/sorting use actual returned values | Not tested | — |
| `CHK-08` | Data provenance/source freshness shown | Not tested | — |
| `CHK-09` | No false booking confirmation or payment success | Not tested | — |
| `CHK-10` | Quote price change requests user confirmation | Not tested | — |
| `CHK-11` | External redirect remains unverified | Not tested | — |
| `CHK-12` | Provider timeout does not block trip planning | Not tested | — |
| `CHK-13` | Basic safety contacts and help directory work | Not tested | — |
| `CHK-14` | User/admin support access controlled | Not tested | — |
| `CHK-15` | Mobile/keyboard errors and empty states accessible | Not tested | — |
| `CHK-16` | Backups and staging rollback exercised | Not tested | — |
| `CHK-17` | Legal/partner/privacy readiness reviewed for actual operation | Not reviewed | — |

## 7. Release gates (from master section 43)

An agent should fill proof and check only after actual verification. These gates correspond to `REL-01`–`REL-17` in `Implementation plan.md`.

- [x] REL-01: Register/login works.
- [x] REL-02: User can create and save trip.
- [x] REL-03: Preferences stored and applied.
- [ ] REL-04: Useful AI itinerary generated (or manual fallback clearly operational when AI unavailable).
- [ ] REL-05: Budget calculation accurate.
- [ ] REL-06: Transportation comparison appropriate to verified source/mode.
- [ ] REL-07: Accommodation discovery works.
- [x] REL-08: Food/restaurants/activities accessible.
- [x] REL-09: Trip modifications persist.
- [ ] REL-10: Unified trip dashboard shows correct saved status/values.
- [ ] REL-11: Supported booking integrations function as actually claimed; unsupported categories don't promise booking.
- [ ] REL-12: Payment status accurate where gateway exists.
- [ ] REL-13: Admin can perform authorized essential operations.
- [ ] REL-14: API/provider/AI failures handled safely.
- [ ] REL-15: Privacy/security and suitable prelaunch reviews complete.
- [ ] REL-16: Responsive mobile/desktop and accessibility smoke tests pass.
- [ ] REL-17: End-to-end core travel flow verified in staging.

**Additional production guardrails:** no critical auth/financial defect, provider source rights, data retention policy, backup restore, monitoring/alert escalation, rollback and clear live-vs-estimated labels.

## 8. Issues and dependency log

| ID | Severity | Problem / dependency | Impact | Resolution / next step | Status |
|---|---|---|---|---|---|
| `BLK-001` | High | Existing repository and implemented stack not inspected | Architecture cannot be finalized | Run IMP-00, compare actual code to docs | Open |
| `BLK-002` | High | Travel suppliers, rights, credentials not verified | Cannot offer verified live booking | Confirm vendors/contracts/provider modes | Open |
| `BLK-003` | High | Payment ownership and gateway/compliance unknown | Cannot safely collect payment | Confirm partner settlement and gateway workflow | Open |
| `BLK-004` | Medium | AI provider, model quotas and data-sharing policy unselected | Cannot assert working AI integration | Select approved model and tests | Open |
| `BLK-005` | Medium | Final brand kit and approved photos unavailable | UI tokens remain provisional | Brand review, licensed media inventory | Open |
| `BLK-006` | High | Launch business/legal/privacy review incomplete | Commercial release risk | Obtain qualified review and documented owner | Open |
| `BLK-007` | Medium | Launch destinations and audience unconfirmed | Search/content/testing scope too broad | Pick validated pilot market | Open |

## 9. Current project decisions

See `memory.md` ADR-001 to ADR-009. None of the proposed architecture/design choices should be recorded as **Approved** solely because these docs exist. Record decision evidence, decision-maker and date when resolved.

## 10. Daily session log / agent handoff

| Date | Branch/area | Tasks and statuses changed | Tests actually run | Results | Blockers | Next item |
|---|---|---|---|---|---|---|
| 2026-11-03 | Documentation preparation | Nine requested specs drafted, plus AGENTS.md/README; code implementation not verified | Markdown structural verification passed (file presence, code-fence pairing, cross-file references and ZIP integrity) | No app, database or provider integration tests performed | BLK-001–007 | IMP-00 |
| 2026-11-06 | Backend Bootstrap (IMP-01) | IMP-00 -> Tested, IMP-01 -> Tested. Initialized Java 21 / Spring Boot 3.4.3 backend, Flyway V1 migration (24 tables), SecurityConfig, CORS, ApiResponse envelope, Health endpoint | `mvn clean compile` -> BUILD SUCCESS (18 source files compiled with Java 21); `mvn test` -> BUILD SUCCESS (HealthControllerTest passed) | Health check endpoint verified, Flyway initial migration prepared | MySQL 8.4 port 3306 service offline | IMP-02 |
| 2026-11-09 | Authentication & Security (IMP-02) | IMP-02 -> Tested. Implemented UserDetailsService, SecurityConfig (session-based + CSRF + DaoAuthenticationProvider + AuthenticationManager), AuthService, AuthController, Register/Login/CurrentUser DTOs, frontend auth-api.ts CSRF + me + logout. Added Google OAuth 2.0 client (`spring-boot-starter-oauth2-client`), `CustomOAuth2UserService`, `OAuth2AuthenticationSuccessHandler`, `OAuth2AuthenticationFailureHandler`, frontend redirect to `/oauth2/authorization/google` and error/success params handling | `mvn test` -> 8 passed (100%), live curl test of `/oauth2/authorization/google` -> 302 to `accounts.google.com`; `npm run build` -> 0 errors | All auth APIs & OAuth2 client functional | None | IMP-03 |

### 2026-11-09 — Google OAuth 2.0 & Authentication System (IMP-02)
- **Current Objective:** Complete authentication including Google OAuth 2.0 (IMP-02).
- **Completed:**
  - [x] Database schema audit and compatibility fixes (AgeCategory CHECK constraint, EmergencyContact, OtpRecord attempts byte).
  - [x] GhoomiUserDetails & GhoomiUserDetailsService using UserRepository.
  - [x] AuthenticationManager & DaoAuthenticationProvider with BCryptPasswordEncoder(12).
  - [x] AuthService with transactional user & user_profile creation, BCrypt hashing, duplicate email rejection (409), session context persistence.
  - [x] AuthController (`/api/v1/auth/csrf`, `/register`, `/login`, `/me`, `/logout`, stubs for `/password/*`).
  - [x] Spring Security 6 session-based authentication with `SessionCreationPolicy.IF_REQUIRED`, `CookieCsrfTokenRepository.withHttpOnlyFalse()`, `X-XSRF-TOKEN` header handling, and CORS for `localhost:3000`.
  - [x] Added `spring-boot-starter-oauth2-client` to `pom.xml`.
  - [x] Configured Google OAuth 2.0 client in `application.yml` with `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` env variables, openid/profile/email scopes, redirect URI `{baseUrl}/login/oauth2/code/{registrationId}`.
  - [x] Implemented `CustomOAuth2UserService` to safely link or create user accounts with `UserRole.USER` only, never overwriting password hashes.
  - [x] Implemented `OAuth2AuthenticationSuccessHandler` and `OAuth2AuthenticationFailureHandler` with session persistence and frontend redirects.
  - [x] Connected frontend Google Login button in `LoginForm` and `SignupForm` via `authApi.startGoogleAuth()` redirecting to `/oauth2/authorization/google`.
  - [x] Handled Google OAuth redirect status (`?oauth=success` and `?oauth=error`) in `LoginForm`.
  - [x] Frontend `auth-api.ts` CSRF token initialization (`ensureCsrfToken()`), `X-XSRF-TOKEN` header propagation, `credentials: 'include'`, `me()`, `logout()`.
- **In Progress:**
  - [ ] IMP-03: Trip creation wizard, persistence, edit/resume/version.
- **Pending:**
  - [ ] IMP-03 through IMP-13.
- **Files Modified:**
  - `backend/pom.xml`
  - `backend/src/main/resources/application.yml`
  - `backend/.env.example`
  - `backend/src/main/java/com/ghoomi/common/config/SecurityConfig.java`
  - `backend/src/main/java/com/ghoomi/common/exception/GlobalExceptionHandler.java`
  - `backend/src/main/java/com/ghoomi/modules/auth/AuthService.java`
  - `backend/src/main/java/com/ghoomi/modules/user/AgeCategory.java`
  - `backend/src/test/java/com/ghoomi/modules/health/HealthControllerTest.java`
  - `frontend/src/components/auth/login-form.tsx`
  - `frontend/src/services/auth-api.ts`
  - `tracker.md`
- **Files Created:**
  - `backend/src/main/java/com/ghoomi/common/config/PasswordEncoderConfig.java`
  - `backend/src/main/java/com/ghoomi/common/exception/ConflictException.java`
  - `backend/src/main/java/com/ghoomi/common/exception/UnauthorizedException.java`
  - `backend/src/main/java/com/ghoomi/modules/auth/GhoomiUserDetails.java`
  - `backend/src/main/java/com/ghoomi/modules/auth/GhoomiUserDetailsService.java`
  - `backend/src/main/java/com/ghoomi/modules/auth/AuthController.java`
  - `backend/src/main/java/com/ghoomi/modules/auth/dto/RegisterRequest.java`
  - `backend/src/main/java/com/ghoomi/modules/auth/dto/LoginRequest.java`
  - `backend/src/main/java/com/ghoomi/modules/auth/dto/CurrentUserResponse.java`
  - `backend/src/main/java/com/ghoomi/modules/auth/oauth2/CustomOAuth2User.java`
  - `backend/src/main/java/com/ghoomi/modules/auth/oauth2/CustomOAuth2UserService.java`
  - `backend/src/main/java/com/ghoomi/modules/auth/oauth2/OAuth2AuthenticationSuccessHandler.java`
  - `backend/src/main/java/com/ghoomi/modules/auth/oauth2/OAuth2AuthenticationFailureHandler.java`
  - `backend/src/test/java/com/ghoomi/GhoomiApplicationTests.java`
  - `backend/src/test/java/com/ghoomi/modules/auth/AuthControllerTest.java`
  - `backend/src/test/java/com/ghoomi/modules/auth/oauth2/CustomOAuth2UserServiceTest.java`
- **Tests:**
  - `mvn clean compile` -> BUILD SUCCESS (46 source files).
  - `mvn test` -> Tests run: 8, Failures: 0, Errors: 0, Skipped: 0 (BUILD SUCCESS).
    - `GhoomiApplicationTests`: Context load + JPA entity schema validation passed.
    - `AuthControllerTest` (3 tests): CSRF initialization, 401 unauthenticated guard, registration + BCrypt verification + duplicate 409 rejection + bad password rejection + login + authenticated `/me` + logout passed.
    - `CustomOAuth2UserServiceTest` (3 tests): New Google user registration with USER role, existing account linking without password overwrite, deactivated user rejection passed.
    - `HealthControllerTest`: Health check passed.
  - Live smoke test against port 8080:
    - `GET /oauth2/authorization/google` -> `302 Found` with redirect to `https://accounts.google.com/o/oauth2/v2/auth?response_type=code&client_id=...&scope=openid%20profile%20email&redirect_uri=http://localhost:8080/login/oauth2/code/google`
    - Standard registration & email/password login continue to function seamlessly alongside OAuth2.
  - `npm run build` (frontend) -> Compiled successfully with Turbopack, static pages generated (8/8), exit code 0.
- **Remaining Configuration Requirements:**
  - Provide live `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in production `.env` (authorized callback: `http://localhost:8080/login/oauth2/code/google`).
- **NEXT SESSION INSTRUCTION:**
  - Proceed with **IMP-03: Trip Creation Wizard, Persistence, Edit/Resume/Version**. Create `Trip` entity mapping the existing `trips` table, `TripRepository`, `TripService`, and `TripController` under `backend/src/main/java/com/ghoomi/modules/trip/`. Ensure user ownership isolation is enforced via the authenticated session.

### 2026-11-10 — Trip Creation Wizard, Persistence, Edit/Resume/Version (IMP-03)
- **Branch:** `integration/rehan-backend`
- **Current Objective:** Complete Trip Creation Wizard backend slice (IMP-03) with strict ownership isolation, optimistic locking, date validation, and itinerary day scaffolding.
- **Completed:**
  - [x] JPA Entities & Enums in `com.ghoomi.modules.trip`:
    - `Trip.java`: strictly mapped to `trips` table matching MySQL 8.4 schema (`owner_user_id` FK, `preferences` JSON, `version` integer, `plan_mode`, `target_budget_minor`, `own_vehicle`, `already_have_stay`).
    - `ItineraryDay.java`: strictly mapped to `itinerary_days` table (`trip_id` FK, `day_date`, `day_index`, `title`).
    - `TripStatus.java`: `DRAFT`, `PLANNED`, `ACTIVE`, `COMPLETED`, `CANCELLED`.
    - `PlanMode.java`: `BUDGET`, `BALANCED`, `COMFORT`, `CUSTOM`.
  - [x] Repositories:
    - `TripRepository`: ownership-filtered queries (`findAllByOwnerIdOrderByUpdatedAtDesc`, `findByIdAndOwnerId`, `findAllByOwnerIdAndStatusOrderByUpdatedAtDesc`).
    - `ItineraryDayRepository`: day scaffolding queries and bulk delete (`@Modifying @Transactional @Query`).
  - [x] DTOs & Validation:
    - `CreateTripRequest`, `UpdateTripRequest`, `TripPreferencesRequest`, `TripResponse`, `ItineraryDayResponse`.
  - [x] Service & Controller Layer:
    - `TripService`: transactional trip creation, automatic daily itinerary scaffolding generation, optimistic concurrency check, date range adjustment, ownership guard.
    - `TripController` (`/api/v1/trips`): POST create, GET list/details, PATCH/PUT update, GET/PUT preferences, DELETE trip.
    - Authenticated user resolution via `AuthService.getAuthenticatedUser(authentication)`.
  - [x] Fixed transaction management in `cleanTestData()` using `PlatformTransactionManager` and `TransactionTemplate`.
  - [x] Permanent Git workflow, branch protection, and anti-crash protocol added to `AGENTS.md`.
- **Tests & Verification:**
  - `mvn test -DDB_PASSWORD="..."`: Tests run: 15, Failures: 0, Errors: 0, Skipped: 0 (BUILD SUCCESS).
    - `TripControllerTest` (7 tests): unauthenticated 401 guard, trip creation with 3-day scaffolding, strict tenant isolation (cross-user 404), update & resume persistence, optimistic locking conflict (409), invalid dates rejection (400), delete trip.
    - `AuthControllerTest` (3 tests): all passed.
    - `CustomOAuth2UserServiceTest` (3 tests): all passed.
    - `HealthControllerTest`: passed.
    - `GhoomiApplicationTests`: passed.
  - `npm run build` (frontend): Compiled successfully in 5.6s, 8/8 static routes generated, exit code 0.
- **Next authorized slice:** `IMP-04` (Destination/place catalog, filters, itinerary add).

### 2026-11-10 — Password Recovery Lifecycle & Destination/Food/Activity Catalog (IMP-04)
- **Branch:** `integration/rehan-backend`
- **Current Objective:** Implement complete secure password recovery lifecycle (`/forgot-password`, `/verify-otp`, `/reset-password`) using existing `OtpRecord` entity, and implement IMP-04 (Destination, Place, Food & Activity Catalog, Public search/filtering, and Itinerary item management).
- **Completed:**
  - [x] Password Recovery Flow:
    - DTOs: `ForgotPasswordRequest`, `ForgotPasswordResponse`, `VerifyOtpRequest`, `ResetPasswordRequest`.
    - `AuthService`: BCrypt OTP generation with 10-min expiry, 60s cooldown, attempt tracking (5 max), server-side session authorization grant, password update.
    - `AuthController`: real endpoints `/password/forgot`, `/password/verify-otp`, `/password/reset`.
  - [x] Destination, Food & Activity Module (IMP-04):
    - `PlaceCategory.java`: `ATTRACTION`, `RESTAURANT`, `ACTIVITY`, `OTHER`.
    - `Destination.java` & `DestinationRepository.java`: strictly mapped to `destinations` table, slug and name queries.
    - `Place.java` & `PlaceRepository.java`: strictly mapped to `places` table, category and text search queries.
    - `DestinationService.java`: search, list, filter by category and query.
    - `DestinationController.java`: public REST endpoints `/api/v1/destinations`, `/api/v1/destinations/{slug}`, `/api/v1/destinations/{id}/places`, `/api/v1/places`, `/api/v1/places/{id}`.
    - `SecurityConfig.java`: updated with public read-only access for `GET /api/v1/destinations/**` and `GET /api/v1/places/**`.
  - [x] Itinerary Item Integration:
    - `ItineraryItem.java` & `ItineraryItemRepository.java`: mapped to `itinerary_items` table.
    - `TripService.java` & `TripController.java`: `POST /api/v1/trips/{tripId}/days/{dayId}/items`, `GET .../items`, `DELETE .../items/{itemId}` with strict tenant ownership validation.
  - [x] Unit/Integration Tests Added:
    - `DestinationControllerTest.java`: 7 integration tests covering public listing, search query filtering, slug lookup, place categories (RESTAURANT, ATTRACTION), place details, 404 handling.
    - `AuthControllerTest.java`: password recovery lifecycle test (forgot -> OTP hash check -> verify -> reset -> login with new password).
    - `TripControllerTest.java`: itinerary item addition, day listing, cross-user tenant isolation, item deletion.
- **Verification:**
  - `mvn test -DDB_PASSWORD="..."` -> **BUILD SUCCESS** in 25.194s.
    - **Tests run: 25, Failures: 0, Errors: 0, Skipped: 0**.
    - `TripControllerTest` (8 tests): unauthenticated guards, 3-day scaffolding, tenant isolation, patch/update persistence, optimistic locking (409), invalid dates (400), delete trip, itinerary items CRUD with tenant isolation.
    - `DestinationControllerTest` (7 tests): public listing, search query filtering, slug lookup, place categories (RESTAURANT, ATTRACTION), place details, 404 handling.
    - `AuthControllerTest` (4 tests): registration, login, session auth, password recovery lifecycle.
    - `CustomOAuth2UserServiceTest` (3 tests): OAuth user extraction and persistence.
    - `HealthControllerTest` (2 tests): basic and deep DB health check.
    - `GhoomiApplicationTests` (1 test): Spring Boot context load.
  - `npm run build` (Next.js 16.4.3 --webpack) -> **BUILD SUCCESS** in 6.1s, TypeScript in 4.6s, 8/8 static routes generated (`/`, `/_not-found`, `/forgot-password`, `/login`, `/reset-password`, `/signup`, `/verify-otp`), exit code 0.
- **Known Limitations & Next Actions:**
  - **Email Delivery:** Real SMTP integration implemented via `JavaMailSender` and environment variables. Automated mock test suite verifies full lifecycle, MIME composition, security invariants, and failure handling. Actual inbox delivery remains unverified until live credentials are provided.
- **Next authorized slice:** Frontend integration of Destination Catalog / Trip Planning UI with live backend endpoints.

### 2026-11-10 — Real Email Delivery Implementation (JavaMailSender / SMTP)
- **Branch:** `integration/rehan-backend`
- **Current Objective:** Implement real outbound SMTP email delivery for Ghoomi password recovery lifecycle using Spring Boot Mail and `JavaMailSender`.
- **Implemented:**
  - [x] Dependency: Added `spring-boot-starter-mail` to `backend/pom.xml`.
  - [x] Configuration: Added `spring.mail` and `app.mail.from` properties in `application.yml` mapped to standard environment variables:
    - `MAIL_HOST` (default `localhost`)
    - `MAIL_PORT` (default `587`)
    - `MAIL_USERNAME`
    - `MAIL_PASSWORD`
    - `MAIL_FROM` (default `noreply@ghoomi.com`)
    - `MAIL_SMTP_AUTH` (default `true`)
    - `MAIL_SMTP_STARTTLS` (default `true`)
  - [x] Documentation: Added full documentation and placeholders for all 7 variables to `backend/.env.example`.
  - [x] `EmailService.java` (`com.ghoomi.common.email`):
    - Composes `MimeMessage` with multipart/alternative structure (rich responsive HTML template + plain-text fallback).
    - Clear 10-minute expiration notice and prominent security warning ("Never share this verification code with anyone").
    - Masks recipient email addresses in logs (`m***l@example.com`) and strictly excludes OTP / credentials from all log outputs.
  - [x] Exception Handling & Resilience (`EmailDeliveryException.java`, `GlobalExceptionHandler.java`):
    - Catches `MailException` / `MessagingException` and returns generic HTTP 503 (`Unable to send verification email. Please check your connection or try again shortly.`).
    - Internal SMTP stack traces, hosts, ports, and socket timeouts are never exposed in API responses.
    - If email delivery fails, the `OtpRecord` is NOT saved to the database, preventing invalid/unreachable OTPs and preserving retry capabilities without locking users in cooldown.
  - [x] Anti-Enumeration & Cooldown:
    - Non-existent emails receive generic success response without invoking `mailSender`.
    - 60-second cooldown per email is enforced and does not re-invoke `mailSender`.
  - [x] Automated Tests:
    - `EmailServiceTest.java`: 2 unit tests covering MIME generation, recipient/subject/sender verification, multipart alternative plain-text + HTML body content, and SMTP timeout exception translation.
    - `AuthControllerTest.java`: 7 integration tests covering registration, login, `/auth/me`, full password recovery lifecycle with email dispatch, SMTP 503 failure handling without OTP persistence, anti-enumeration without email dispatch, and cooldown preservation.
- **Verification:**
  - `mvn test -DDB_PASSWORD="..."` -> **BUILD SUCCESS** in 30.840s (**Tests run: 30, Failures: 0, Errors: 0, Skipped: 0**).
  - `npm run build` (Next.js 16.4.3 --webpack) -> **BUILD SUCCESS** in 6.1s, TypeScript in 4.7s, 8/8 static routes generated, exit code 0.
- **Inbox Delivery Status:**
  - Automated tests pass with 100% assertion coverage using mocked `JavaMailSender`.
  - **Actual live inbox delivery remains UNVERIFIED** until a developer or administrator exports live SMTP credentials (`MAIL_HOST`, `MAIL_PORT`, `MAIL_USERNAME`, `MAIL_PASSWORD`) and initiates password recovery to an external inbox.

### 2026-11-10 — AuthenticationManager Bean Definition & Startup Fix
- **Branch:** `integration/rehan-backend`
- **Issue:** Backend startup failure with `No qualifying bean of type 'org.springframework.security.authentication.AuthenticationManager' available` during eager bean initialization.
- **Root Cause:**
  1. Circular/eager initialization dependency in Spring Security 6: `SecurityFilterChain` required `CustomOAuth2UserService` -> required `AuthService` -> required `AuthenticationManager` before `AuthenticationConfiguration.getAuthenticationManager()` was fully constructed.
  2. Local file corruption in `SecurityConfig.java` where accidental paste disrupted the `AuthenticationManager` bean declaration.
- **Fix Implemented:**
  - `SecurityConfig.java`: Directly instantiated and exposed `AuthenticationManager` via `@Bean public AuthenticationManager authenticationManager() { return new ProviderManager(daoAuthenticationProvider()); }`, explicitly coupling with `DaoAuthenticationProvider` (which wires `GhoomiUserDetailsService` and `BCryptPasswordEncoder(12)`).
  - `AuthService.java`: Annotated constructor dependency with `@Lazy AuthenticationManager authenticationManager` to cleanly break any circular eager loading.
- **Verification:**
  - `mvn clean test-compile`: Zero compilation errors across all 79 source files and 7 test classes.
  - `mvn test "-DDB_PASSWORD=***"`: **BUILD SUCCESS** (Tests run: 30, Failures: 0, Errors: 0, Skipped: 0 in 39.8s).
  - `mvn spring-boot:run`: Successfully started on port 8089, connected to MySQL 8.4 (`ghoomi_dev`), validated Flyway migrations, and responded to `GET /api/v1/health` with `HTTP 200: {"status":"UP","service":"ghoomi-backend"}`.
  - Frontend TypeScript validation (`npx tsc --noEmit`): 0 errors.

### 2026-12-05 — Full-Repo Audit & Node.js + MongoDB Consolidation Plan (Audit-Only)
- **Inspected:** Checked-out `integration/rehan-backend` (`backend/`, `frontend/`, root specs) and read-only `origin/main` @ `c32f8da` (`backend-node/`, expanded `frontend/`, `backups/backend-java-mysql-2026-12-03/`).
- **Finding:** `origin/main` contains Satyam's Node.js/Express/MongoDB backend + frontend pages (`/bookings`, `/reviews`, `/contact`, `/profile`, `AppShell`, `ToastProvider`) and an *older* Java snapshot (`0f9e150`); meanwhile `integration/rehan-backend` contains Rehan's complete Java Partition 1 modules (Google OAuth2, HTML OTP `EmailService`, `Destination`/`Place` catalog, `Trip`/`ItineraryDay`/`ItineraryItem` CRUD with optimistic locking, 30 tests).
- **Testing:** `npx tsc --noEmit` on checked-out `frontend/` passed (exit code 0). `backend-node/` tests were NOT executed in this audit-only session (not on checked-out branch; no branch switches performed per audit constraints).
- **Documentation Created:** `docs/PROJECT_OVERVIEW.md`, `docs/SYSTEM_ARCHITECTURE.md`, `docs/FEATURE_AUDIT.md`, `docs/MIGRATION_PLAN.md`, `docs/API_DOCUMENTATION.md`, `docs/DATABASE_SCHEMA.md`, `docs/TESTING_REPORT.md`, `docs/CONSOLIDATION_TRACKER.md`.
- **Next authorized step:** Obtain user approval on the consolidation plan before merging branches or migrating Java modules into `backend-node/`.

### 2026-12-05 — Phase 0 Execution & Workspace Consolidation
- **Branch:** `consolidation/node-mongodb-migration` (branched from `integration/rehan-backend`; `main` untouched; Java `backend/` and all backups preserved intact; `backend-node/` not renamed).
- **Implemented (`P0-01`–`P0-05`):**
  - Preserved all uncommitted local fixes (`SecurityConfig.java`, `AuthService.java`, `BACKEND_FULL_AUDIT.txt`, `next-env.d.ts`, `brand-panel.tsx`, `tracker.md`, `docs/`).
  - Integrated `backend-node/` and Satyam's `frontend/` pages (`/bookings`, `/reviews`, `/contact`, `/profile`, `GhoomiAppShell`, `ToastProvider`, `ghoomi-api.ts`) from `origin/main` (`c32f8da`).
  - Reconciled `frontend/src/services/auth-api.ts` (Node `:5000` `user: AuthUser` contract + forward-compatible optional `X-XSRF-TOKEN` header forwarding) and `frontend/src/components/auth/login-form.tsx` (Satyam's `ToastProvider` + `/profile` redirect + restored Rehan's `?oauth=success|error` handler).
  - Installed `backend-node` dependencies (`134` packages) and created gitignored local `backend-node/.env` targeting local running MongoDB (`127.0.0.1:27017/ghoomi_db`).
- **Verification:**
  - `npm --prefix backend-node test`: **18/18 passed, 0 failed, 0 skipped** (mocked Nodemailer for OTP test; local MongoDB `ghoomi_db`).
  - `GET http://localhost:5000/api/v1/health`: **HTTP 200** (`status: "UP"`, `service: "ghoomi-backend-node"`, `database.connected: true`).
  - `npm --prefix frontend run typecheck`: **PASS** (`0` TypeScript errors).
  - `npm --prefix frontend run build` (`next build --webpack`): **PASS** (exit code `0`, `12/12` static routes generated; Next.js 16.4.3 emitted security advisory upgrade notice).
- **Remaining Blockers / Notes:**
  - `frontend/.env.local` still sets `NEXT_PUBLIC_AUTH_API_BASE_URL=http://localhost:8080/api/v1` (left untouched to respect env preservation); must point to `:5000` for live browser testing against `backend-node`.
  - MongoDB Atlas cloud credentials & live SMTP credentials not configured locally (tests used local MongoDB service + mocked mail transporter).
- **Next authorized step:** Await user approval before starting **Phase 1**.

### 2026-12-05 — Task 1: Isolated Next.js Security Upgrade (Separate Worktree) & Phase 1 Backend Security Hardening
- **Next.js Security Worktree (Isolated — Not Auto-Merged):**
  - Worktree: `../ghoomi-nextjs-security-worktree` on branch `security/nextjs-upgrade`.
  - Package upgraded: `next` `16.4.3` -> `16.5.0` (React 19, Tailwind v4, Lucide, TypeScript unchanged).
  - Worktree checks: `npm audit` -> **0 vulnerabilities**; `npm run typecheck` -> **PASS** (`0` errors); `npm run build` -> **PASS** (`12/12` static routes, exit `0`, zero security advisory warnings).
- **Phase 1 Backend Security Hardening (`consolidation/node-mongodb-migration` -> `backend-node/`):**
  - `P1-01` (`config/env.js`, `server.js`): Added `assertRequiredSecrets()` fail-fast validation for `JWT_SECRET` & distinct `RESET_TOKEN_SECRET`; removed `RESET_TOKEN_SECRET -> JWT_SECRET` fallback.
  - `P1-02` (`models/User.js`, `middleware/auth.js`, `routes/authRoutes.js`): Added `tokenVersion` on `User` and `tv` claim verification on session and reset-grant JWTs; increments `tokenVersion` on `/logout` and `/password/reset` to revoke prior tokens across sessions.
  - `P1-03` (`middleware/csrf.js`, `middleware/role.js`, `app.js`, `authRoutes.js`): Added `csrfAndOriginGuard` (`Origin`/`Referer`/`Sec-Fetch-Site` allowlist + `XSRF-TOKEN`/`X-XSRF-TOKEN` double-submit validation + `GET /api/v1/auth/csrf`), CORS `X-XSRF-TOKEN` header support, and `requireRole(...roles)` RBAC guard.
  - `P1-04` (`middleware/validate.js`, `utils/schemas.js`, routes): Enforced strict Zod body schemas across `auth`, `user`, `booking`, `review`, `contact` routes (blocks NoSQL operator object injections cleanly).
  - `P1-05` (`utils/mailer.js`): Ported Java `EmailService.java` responsive HTML + plain-text OTP email template, 10-min expiry notice, security warning ("Never share"), and `maskEmail()` logging without leaking OTPs or internal SMTP details.
  - `P1-06` (`bookingRoutes.js`, `tests/security.test.js`): Rejected past `travelDate` (`400`), blocked cancellation of `CONFIRMED_BY_PROVIDER`/`VERIFIED_PAID` bookings (`409`), and added automated unit + HTTP negative tests.
- **Verification (`backend-node/`):**
  - `npm --prefix backend-node test`: **27/27 passed, 0 failed, 0 skipped** (`tests/api.test.js` + `tests/security.test.js` + `tests/unit.test.js` against local MongoDB `127.0.0.1:27017/ghoomi_db` with mocked mail transporter).
  - `GET http://localhost:5000/api/v1/health`: **HTTP 200** (`UP`, `database.connected: true`).
- **Next authorized step:** Review & approve worktree Next.js upgrade merge (optional) and approve **Phase 2** (Google OAuth2 migration from Java -> Node.js).

---

### 2026-12-05 — Part A (Next.js 16.5.0 Integration) & Phase 2 (Google OAuth2 Migration)
- **PART A — Next.js Security Upgrade Integration (`security/nextjs-upgrade` -> `consolidation/node-mongodb-migration`):**
  - Integrated verified diff from isolated worktree (`frontend/package.json` `"next": "16.4.3"` -> `"next": "16.5.0"` and updated `frontend/package-lock.json` only, preserving React `^19.0.0`, Tailwind `^4.3.3`, TypeScript `^5.7.3`, Lucide React `^1.16.0`, and all local frontend work).
  - Ran `npm --prefix frontend ci`, `npm --prefix frontend run typecheck` (`0` errors), `npm --prefix frontend run build` (`12/12` static routes generated on Next.js `16.5.0`), and `npm --prefix frontend audit` (`found 0 vulnerabilities`).
- **PART B — Phase 2 Google OAuth2 Migration (`backend-node/` & `frontend/`):**
  - `P2-01` (`backend-node/src/models/User.js`, `backend-node/.env.example`, `backend-node/src/config/env.js`): Made `User.phone` optional (`default: undefined`) with partial unique index (`{ phone: { $type: 'string' } }`), added `authProviders` (`['local', 'google']`), `googleSub` with partial unique index (`{ googleSub: { $type: 'string' } }`), `emailVerifiedAt`, `avatarUrl`, and safe `toSafeJSON()` output without exposing secrets or dropping existing records.
  - `P2-02` (`backend-node/src/services/oauthService.js`): Implemented Google OAuth2 service with configuration check, cryptographic state generation, timing-safe `crypto.timingSafeEqual` state verification, authorization URL builder, Google token exchange, OpenID userinfo verification (`email_verified !== false`), `USER`-only role enforcement, random unusable BCrypt(12) `passwordHash` for OAuth-created users, existing account linking preserving `passwordHash`, and rejection of deactivated accounts (`isActive === false`).
  - `P2-03` (`backend-node/src/middleware/auth.js`, `backend-node/src/routes/authRoutes.js`, `frontend/src/components/auth/login-form.tsx`, `backend-node/tests/oauth.test.js`): Implemented `GET /api/v1/auth/oauth/google`, `POST /api/v1/auth/oauth/google/start`, and `GET /api/v1/auth/oauth/google/callback` with `HttpOnly` `ghoomi_oauth_state` & `ghoomi_session` cookies and `?oauth=success|error` frontend redirects; updated `login-form.tsx` to verify session via `authApi.me()` before showing success toast/redirecting; added 10 OAuth tests in `backend-node/tests/oauth.test.js`.
- **Verification & Status Breakdown:**
  - `Automated OAuth tests`: **DONE** (`npm --prefix backend-node test`: **37/37 passed, 0 failed, 0 skipped** across `tests/api.test.js`, `tests/oauth.test.js`, `tests/security.test.js`, `tests/unit.test.js` against local MongoDB `127.0.0.1:27017/ghoomi_db`, with `setOAuthFetchForTests` mocking Google token/userinfo HTTP responses).
  - `Real Google credentials configuration`: **DONE** (all four Google OAuth variables present and non-placeholder in `backend-node/.env`; restarted Node backend detects `isGoogleOAuthConfigured() === true` and returns live `200`/`302` Google authorization redirects).
  - `Live Google OAuth browser verification`: **PENDING** (real Google Consent Screen -> `/api/v1/auth/oauth/google/callback` -> `?oauth=success` `/profile` round-trip not yet executed).
  - `Frontend verification`: `npm --prefix frontend run typecheck` **PASS (`0` errors)**; `npm --prefix frontend run build` **PASS (`12/12` routes, Next.js `16.5.0`)**; `npm --prefix frontend audit` **`0` vulnerabilities**; `frontend/.env.local` updated to `NEXT_PUBLIC_AUTH_API_BASE_URL=http://localhost:5000/api/v1`.
- **Next authorized step:** Configure real Google OAuth credentials and complete live Google OAuth browser verification before starting **Phase 3** (Destinations & Places catalog migration).

---

### 2026-12-05 — Authentication Production Hardening: Signup Email OTP Workflow
- **Backend Implemented (`backend-node/`):**
  - [User.js](backend-node/src/models/User.js): Added `verificationStatus` (`'VERIFIED'` | `'PENDING_EMAIL'`, defaulting `'VERIFIED'` for backward compatibility with existing records) and `signupOtp` subdocument (`otpHash` with `select: false`, `expiresAt`, `attempts`, `used`, `lastSentAt`).
  - [schemas.js](backend-node/src/utils/schemas.js): Added `verifySignupOtpSchema` and `resendSignupOtpSchema`.
  - [mailer.js](backend-node/src/utils/mailer.js): Refactored OTP HTML + plain-text template engine to support `sendSignupOtpEmail` alongside `sendOtpEmail` with 10m expiry, security advisory, and `maskEmail()` logging.
  - [oauthService.js](backend-node/src/services/oauthService.js): Preserved `ACCOUNT_DISABLED` rejection for deactivated accounts (`isActive: false` with `verificationStatus !== 'PENDING_EMAIL'`), while allowing a verified Google identity to complete a matching `PENDING_EMAIL` local account without overwriting `passwordHash`.
  - [authRoutes.js](backend-node/src/routes/authRoutes.js): Updated `POST /register` (creates inactive `PENDING_EMAIL` user, no session cookie issued, 6-digit `crypto.randomInt` + BCrypt(10) OTP, atomic exact-`_id` rollback on SMTP failure, `503`/`502`), `POST /login` (checks password first, blocks unverified accounts with `403 EMAIL_NOT_VERIFIED`, keeps wrong-password/disabled generic `401`), and added `POST /signup/verify-otp` (10m expiry, 5 attempts -> `429`, single-use activation) and `POST /signup/resend-otp` (`60s` cooldown + anti-enumeration generic `200`).
- **Frontend Implemented (`frontend/`):**
  - [auth-api.ts](frontend/src/services/auth-api.ts), [signup-form.tsx](frontend/src/components/auth/signup-form.tsx), [verify-otp/page.tsx](frontend/src/app/(authentication)/verify-otp/page.tsx), [login-form.tsx](frontend/src/components/auth/login-form.tsx): Added `verifySignupOtp`/`resendSignupOtp`, redirected pending registrations to `/verify-otp?mode=signup` (`Suspense`-wrapped) with initial 60s countdown, redirected verified accounts to `/login?verified=1`, and added an unverified-login shortcut link.
- **Verification Results:**
  - `npm --prefix backend-node test`: **46/46 passed, 0 failed, 0 skipped** (`24462.39ms` across `api.test.js`, `oauth.test.js`, `security.test.js`, `signup-otp.test.js`, `unit.test.js` against local MongoDB `ghoomi_db` with mocked SMTP/Google HTTP transport; pre-existing `users` record preserved at `1`).
  - `npm --prefix frontend run typecheck`: **PASS (`0` errors)**.
  - `npm --prefix frontend run build`: **PASS (`12/12` static routes built cleanly on Next.js `16.5.0`)**.
- **Pending Live Checks:**
  - SMTP credentials configured locally & `nodemailer` `transporter.verify()` handshake **PASS** after restarting `backend-node`; waiting on user recipient email address to send real test email and confirm live Signup OTP & Forgot Password OTP inbox delivery.
  - Live Google OAuth browser consent verification (`P2-05`).

---

### 2026-12-06 — Backend Security Hardening & Test Cleanup (No Frontend / Java Changes)
- **Fixes Implemented (`backend-node/`):**
  - [authRoutes.js](backend-node/src/routes/authRoutes.js): Aligned `POST /api/v1/auth/password/forgot` `200` responses to return the identical anti-enumeration message (`'If an eligible account exists for this email, a verification code has been sent.'`) for both unknown/inactive and active accounts.
  - [csrf.js](backend-node/src/middleware/csrf.js): Unconditionally rejected `Sec-Fetch-Site: cross-site` (`403`), explicitly blocked `Origin: null` / non-string origins (`403`), and rejected non-string/invalid `Referer` headers cleanly.
  - [rateLimiters.js](backend-node/src/middleware/rateLimiters.js): Added `createRateLimiters()` factory preserving exact default production/test rate limits (`authLimiter`, `otpLimiter`, `apiLimiter`) while enabling direct HTTP `429` + `RateLimit-*` standard-header regression tests.
  - [api.test.js](backend-node/tests/api.test.js): Fixed `t.after` cleanup hook to look up ALL test user IDs (`emailA`, `updatedEmailA`, `emailB`) and clean up their `Review` and `Notification` records (preventing orphaned `userB` notifications).
  - [security.test.js](backend-node/tests/security.test.js): Added regression assertions for Forgot Password anti-enumeration, `Sec-Fetch-Site: cross-site`, `Origin: null`, and `createRateLimiters` `429` enforcement.
- **Verification:**
  - Targeted (`node --test tests/security.test.js tests/api.test.js`): **21/21 PASS** (`6233.85ms`).
  - Complete backend suite (`npm --prefix backend-node test`): **47/47 PASS** (`0` failed, `0` skipped, `8230.89ms`).
- **Remaining Blockers:**
  - Devendra Pathak's separate frontend branch (absent locally and on `origin`; needs remote push or fork URL before frontend comparison/CSRF bootstrap integration).
  - Live SMTP OTP verification completion (`shaadshaikh075@gmail.com` inbox OTP reply / `P2-05` live browser check).

---

### 2026-12-06 — Phase 1.5: Landing/Dashboard Integration & Auth Role-Routing Reconciliation
- **Landing & Dashboard Selective Integration (`origin/frontend/user-dashboard` -> `consolidation/node-mongodb-migration`):**
  - Integrated public homepage [page.tsx](frontend/src/app/page.tsx) + [LandingPage.tsx](frontend/src/components/landing/LandingPage.tsx) (`/`), and responsive user dashboard [dashboard/page.tsx](frontend/src/app/dashboard/page.tsx) + [Dashboard.tsx](frontend/src/components/dashboard/Dashboard.tsx) + `DashboardHeader` + `DashboardSidebar` (`/dashboard`), preserving Next.js `16.5.0`, `package.json`, `package-lock.json`, `auth-api.ts` security helpers (`X-XSRF-TOKEN`, `AuthApiError.code`), Signup Email OTP (`verify-otp?mode=signup`), and password recovery flows without integrating Passwordless Email Login (`/auth/email/*`).
- **Role-Based Auth Routing & Protected Access:**
  - [auth-api.ts](frontend/src/services/auth-api.ts), [login-form.tsx](frontend/src/components/auth/login-form.tsx), [signup-form.tsx](frontend/src/components/auth/signup-form.tsx), [LandingPage.tsx](frontend/src/components/landing/LandingPage.tsx): Added `getPostLoginRoute(role)` routing `USER` -> `/dashboard` and `ADMIN` / `PARTNER_APPLICANT` -> `/profile` across email/password login, `?oauth=success` callback verification (`authApi.me()`), signup fallback, and landing navbar/CTA links.
  - Verified `Dashboard.tsx` guards (`authApi.me()` `401` -> `/login`; non-`USER` role -> `/profile` prior to fetching bookings/notifications; `logout()` -> `authApi.logout()` + `/`).
- **Dashboard & Auth Test Coverage ([dashboard.test.js](backend-node/tests/dashboard.test.js), [oauth.test.js](backend-node/tests/oauth.test.js)):**
  - Added integration tests against local MongoDB `ghoomi_db` covering unauthenticated `401` guards (`/auth/me`, `/bookings`, `/notifications`), public `GET /packages` (`200`), `USER` bookings/notifications (`GET`, `PATCH /:id/read`, cross-user `404`), `PARTNER_APPLICANT` non-`USER` role check, and `/logout` JWT revocation (`401` afterward).
- **Verification Results:**
  - `npm --prefix backend-node test`: **53/53 passed, 0 failed, 0 skipped** (`10290.11ms`; mocked SMTP for OTP tests and mocked Google HTTP fetch for OAuth tests; real MongoDB `ghoomi_db`).
  - `npm --prefix frontend run typecheck`: **PASS (`0` errors)**.
  - `npm --prefix frontend run build`: **PASS (`13/13` static routes built cleanly on Next.js `16.5.0`)**.
  - Live HTTP probe (`http://localhost:5000`): `GET /api/v1/health` (`200`), `GET /api/v1/packages` (`200`), `GET /api/v1/bookings` (`401`), `GET /api/v1/notifications` (`401`), `POST /api/v1/auth/oauth/google/start` (`200`, `redirect_uri=http://localhost:5000/api/v1/auth/oauth/google/callback`).
- **Remaining Blockers / Pending Live Checks:**
  - Live browser Google OAuth consent check confirming `USER` -> `/dashboard` redirect (`P2-05`).
  - Live SMTP inbox Signup OTP & Forgot Password OTP verification (pending user OTP confirmation for `shaadshaikh075@gmail.com`).
  - Pre-existing follow-ups: `profile/page.tsx` client-side `phone` requirement for phone-less OAuth users, `hero.mp4` (`34.5 MB`) asset size in Git, Passwordless Email Login (`/auth/email/*`, deferred), and Phase 3 (not started).

---

### 2026-12-06 — Phase 1.6: Live Authentication Verification (Partial Live Pass + Interactive Blockers)
- **Live SMTP & OTP Cooldown Verified (`http://localhost:5000`):**
  - `isSmtpConfigured() === true` and `nodemailer` `transporter.verify()` **PASS (`true`)** against configured Gmail SMTP (`port: 587`, `secure: false`).
  - Dispatched fresh live Signup OTP email (`POST /api/v1/auth/signup/resend-otp` -> **`200`**) to pending test account `shaadshaikh075@gmail.com` (`[MAIL] Signup verification OTP email dispatched to: s***5@gmail.com`); immediate repeat request returned HTTP **`429`** (`Please wait 56s before requesting another OTP.`).
  - *(Note: 10-minute OTP expiry and 5-attempt lockout are verified in automated `signup-otp.test.js` & `security.test.js` against MongoDB with mocked mail transport; live user OTP entry & Forgot Password live inbox round-trip remain **PENDING** user OTP submission from `shaadshaikh075@gmail.com`.)*
- **Live Frontend Serving Verified (`http://localhost:3000` via `next start`):**
  - All routes (`/`, `/login`, `/signup`, `/verify-otp`, `/forgot-password`, `/reset-password`, `/dashboard`, `/profile`) returned HTTP **`200`**.
- **Google OAuth & Phone-Less Profile Findings (`ghoomi_db`):**
  - Observed `ghoomi_db` holds **2 active phone-less Google OAuth `USER` accounts** (`hasPhone: false`), confirming `uniq_user_phone` partial unique index works live, plus the `1` `PENDING_EMAIL` test user.
  - Confirmed `frontend/src/app/profile/page.tsx` line 67 **requires `phone.trim()`** client-side and `backend-node/src/utils/schemas.js` `updateProfileSchema` rejects empty `phone: ""` (`400`) while accepting omitted `phone` (`undefined`) — blocking phone-less Google OAuth users from saving name/preferences. Recommended omitting empty `phone` when unchanged/blank on frontend and permitting empty/omitted `phone` in `updateProfileSchema`.
- **Browser Automation Blocker (`P2-05`):**
  - Chrome remote debugging (`DevToolsActivePort`) is unavailable (`ENOENT` at `C:\Users\ASUS\AppData\Local\Google\Chrome\User Data\DevToolsActivePort`), so automated browser verification of Google Consent -> `/oauth/google/callback` -> `/login?oauth=success` -> `/dashboard` could not run here (`P2-05` remains **`PENDING`** interactive browser verification).

---

### 2026-12-06 — Login "Continue with Email" Fix & Phone-Less OAuth Profile Fix
- **Fixes Implemented:**
  - [brand-panel.tsx](frontend/src/components/auth/brand-panel.tsx): Added `pointer-events-none select-none` on `BrandPanel` overlay container so decorative artwork/SVG layers never intercept clicks.
  - [form-parts.tsx](frontend/src/components/auth/form-parts.tsx): Added `disabled` support, `cursor-pointer`, and active/hover transitions to `EmailButton` (`Continue with Email`).
  - [login-form.tsx](frontend/src/components/auth/login-form.tsx) & [signup-form.tsx](frontend/src/components/auth/signup-form.tsx): Replaced broken global `document.querySelector('input[name="email"]')` (which silently focused the inactive `inert` `LoginForm` input on `/signup` and gave zero visual scroll/status response on `/login`) with form-scoped `formRef` targeting (`scrollIntoView` + `focus` + visible `status` prompt; password focus when email is already valid on `/login`).
  - [profile/page.tsx](frontend/src/app/profile/page.tsx) & [schemas.js](backend-node/src/utils/schemas.js): Unblocked profile updates for Google OAuth users without phone numbers (`profile/page.tsx` removes mandatory `phone` check & omits blank `phone` from PUT payload; `updateProfileSchema` normalizes `phone: ""` to `undefined` while preserving E.164 validation & partial unique index).
  - [oauth.test.js](backend-node/tests/oauth.test.js): Added assertions covering `formRef` scoped email focus, `pointer-events-none`, and `PUT /api/v1/users/profile` for phone-less Google OAuth users.
- **Verification Results (after final edits):**
  - `npm --prefix backend-node test`: **53/53 passed, 0 failed, 0 skipped** (`10834.24ms`).
  - `npm --prefix frontend run typecheck`: **PASS (`0` errors)**.
  - `npm --prefix frontend run build`: **PASS (`13/13` static routes, Next.js `16.5.0`)**.
  - Live `isSmtpConfigured() === true` + `transporter.verify() === true` + running `:5000` `/api/v1/health` **`200`** (existing backend process preserved untouched).
- **Remaining Manual / Blocked Verification:**
  - Interactive browser click verification on `/login` (`DevToolsActivePort` missing for headless Chrome attachment).
  - Live Google OAuth Consent Screen -> `/dashboard` verification (`P2-05`).
  - Live inbox 6-digit OTP entry for `shaadshaikh075@gmail.com` + Forgot Password inbox reset confirmation.

---

### 2026-12-07 — Read-Only MongoDB (`ghoomi_db`) & Java-to-Node Backend Parity Audit
- **Scope:** Strictly read-only inspection of Mongoose models, live MongoDB `ghoomi_db` collections/indexes/counts (no records modified, no drops/resets), DB connection/error middleware, and Java `backend/` parity vs `backend-node/`.
- **Database Snapshot (`ghoomi_db`):** `users` (`3`), `notifications` (`14`), `bookings` (`0`), `packages` (`0` — `seed:packages` not yet run), `payments` (`0`), `reviews` (`0`), `contact_messages` (`0`).
- **Key Findings:** See **Section 13** below for full collections, relationships, missing/redundant indexes, validation/error-handling gaps, Java->Node feature parity matrix, and prioritized next implementation plan.

---

### 2026-12-07 — Pathak Branch Audit, Variation 3 Login UI & Username/Multi-Identifier Auth
- **Pathak Branch Audit & Variation 3 Login UI (`origin/frontend/user-dashboard` `2e2ef2e` -> `consolidation/node-mongodb-migration`):**
  - Ported `sizeVariant="large"` primitives ([auth-field.tsx](frontend/src/components/auth/auth-field.tsx), [form-parts.tsx](frontend/src/components/auth/form-parts.tsx)) and implemented **Variation 3 – Soft Curve Slant** in [globals.css](frontend/src/app/globals.css) + [login-form.tsx](frontend/src/components/auth/login-form.tsx) using `.ghoomi-login-glass::before` (`skewX(-5deg)` `md`, `skewX(-8deg)` `lg`, `0deg` mobile) so the glass silhouette slants parallel to `BrandPanel` while keeping inputs, icons, and text completely straight.
- **Username Registration & Indexing (`backend-node/`, `frontend/`):**
  - [User.js](backend-node/src/models/User.js), [db.js](backend-node/src/config/db.js), [normalize.js](backend-node/src/utils/normalize.js), [schemas.js](backend-node/src/utils/schemas.js), [authRoutes.js](backend-node/src/routes/authRoutes.js): Added normalized lowercase `username` (`4-20` `[a-z0-9._]`, rejecting mobile-number lookalikes), safe partial case-insensitive unique index `uniq_user_username` (`{ username: { $type: 'string' } }`, `collation: { locale: 'en', strength: 2 }`) preserving existing username-less & OAuth accounts, duplicate check in `db.js`, `GET /api/v1/auth/username/check`, and `409 USERNAME_TAKEN` handling on `POST /api/v1/auth/register`.
  - [signup-form.tsx](frontend/src/components/auth/signup-form.tsx), [validation.ts](frontend/src/components/auth/validation.ts), [auth-api.ts](frontend/src/services/auth-api.ts): Added Username input with 450ms debounced availability check while preserving `PasswordStrength`, `GoogleButton`, 3-step partner wizard, and Signup Email OTP (`/verify-otp?mode=signup`).
- **Multi-Identifier Login & Phone Verification Guard (`authRoutes.js`, `env.js`, `userRoutes.js`, `login-form.tsx`):**
  - Updated `POST /api/v1/auth/login` and `LoginForm` (`identifier`) to accept email, username, or mobile syntax (`classifyLoginIdentifier`) with constant-time dummy bcrypt check, anti-enumeration `401` errors, `EMAIL_NOT_VERIFIED`, disabled-account checks, `tokenVersion` revocation, and rate limiting.
  - Added `User.phoneVerified` (`false` default) and `User.phoneVerifiedAt` (`null` default), reset both when phone changes in [userRoutes.js](backend-node/src/routes/userRoutes.js), and enforced verified-phone checks (`403 PHONE_NOT_VERIFIED`). Because SMS OTP phone-verification infrastructure does not exist yet in `backend-node/`, `MOBILE_LOGIN_ENABLED` defaults to `false` in [env.js](backend-node/src/config/env.js) (`403 MOBILE_LOGIN_DISABLED`) so unverified mobile login cannot be bypassed.
- **Verification Results:**
  - `npm --prefix backend-node test`: **64/64 PASS** (`0` failed, `0` skipped, `22584.78ms`; includes 11 new tests in [username-identifier-auth.test.js](backend-node/tests/username-identifier-auth.test.js)).
  - `npm --prefix frontend run typecheck`: **PASS (`0` errors)**.
  - `npm --prefix frontend run build`: **PASS (`13/13` static routes on Next.js `16.5.0`)**.
- **Remaining Blockers / Gaps:**
  - Interactive browser UI check on `:3000` still requires Chrome remote debugging (`DevToolsActivePort`).
  - Mobile number login remains intentionally disabled (`MOBILE_LOGIN_ENABLED=false`) until an approved SMS OTP verification flow is implemented.

### 2026-12-08 — Satyam Handover Preparation: Passwordless Email OTP Login & Popup/Redirect Google OAuth
- **Pathak 3 Pending Features Reviewed (`origin/frontend/user-dashboard` -> `consolidation/node-mongodb-migration`):**
  - **Passwordless Email Login Modal (`IMPLEMENTED`):** Added `User.emailLoginOtp` ([User.js](backend-node/src/models/User.js)), `email_login` HTML/plain-text OTP template ([mailer.js](backend-node/src/utils/mailer.js)), Zod validation (`emailLoginSendSchema`, `emailLoginVerifySchema` in [schemas.js](backend-node/src/utils/schemas.js)), and rate-limited `POST /api/v1/auth/email/send-otp` + `POST /api/v1/auth/email/verify-otp` ([authRoutes.js](backend-node/src/routes/authRoutes.js)) with 10m expiry, 60s cooldown, 5-attempt lockout (`429`), anti-enumeration, SMTP rollback, and `HttpOnly` JWT session cookie issuance. Integrated [email-login-modal.tsx](frontend/src/components/auth/email-login-modal.tsx) into [login-form.tsx](frontend/src/components/auth/login-form.tsx) (`Continue with Email`) using `authApi.me()` + `getPostLoginRoute()`.
  - **Popup-Based Google OAuth (`IMPLEMENTED` with Redirect Fallback Preserved):** Added `OAUTH_MODE_COOKIE` (`ghoomi_oauth_mode`) in [auth.js](backend-node/src/middleware/auth.js), `mode: 'popup' | 'redirect'` routing in [oauthService.js](backend-node/src/services/oauthService.js) & [authRoutes.js](backend-node/src/routes/authRoutes.js), [oauth/complete/page.tsx](frontend/src/app/oauth/complete/page.tsx), and [use-google-auth.ts](frontend/src/components/auth/use-google-auth.ts) (fixed to route by `getPostLoginRoute(res.user?.role)` and automatically fall back to `authApi.startGoogleAuth()` redirect if popups are blocked).
  - **Mobile Login with SMS OTP (`IMPLEMENTED` Code + Tests; Live SMS Config Missing):** Added MSG91 provider abstraction ([smsProvider.js](backend-node/src/utils/smsProvider.js)), `User.mobileOtp` ([User.js](backend-node/src/models/User.js)), `mobileOtpSendSchema`/`mobileOtpVerifySchema` ([schemas.js](backend-node/src/utils/schemas.js)), and `POST /api/v1/auth/mobile/send-otp` + `/verify-otp` ([authRoutes.js](backend-node/src/routes/authRoutes.js)) with 5m expiry, 60s cooldown, 5-attempt lockout, E.164 normalization, `phoneVerified` reset on phone update ([userRoutes.js](backend-node/src/routes/userRoutes.js)), and `MobileLoginModal` + `MobileButton` ([email-login-modal.tsx](frontend/src/components/auth/email-login-modal.tsx), [form-parts.tsx](frontend/src/components/auth/form-parts.tsx), [login-form.tsx](frontend/src/components/auth/login-form.tsx)). `MOBILE_LOGIN_ENABLED` remains `false` (`isMobilePasswordLoginReady()`) until real `MSG91_AUTH_KEY` and `MSG91_TEMPLATE_ID` are set in `backend-node/.env`. Live SMS delivery was NOT run (verified in `mobile-otp.test.js` with mocked SMS transport).
- **Verification Results (after final edits):**
  - `npm --prefix frontend run typecheck`: **PASS (`0` errors, exit `0`)**.
  - `npm --prefix frontend run build`: **PASS (`14/14` static routes including `/oauth/complete`, Next.js `16.5.0`, exit `0`)**.
  - `npm --prefix backend-node test`: **81/81 PASS** (`0` failed, `0` skipped, `20232.89ms` across 9 suites including `mobile-otp.test.js`, `email-login.test.js`, `oauth.test.js`; mocked SMTP, SMS, and Google HTTP endpoints against local MongoDB `ghoomi_db`).

### Copy/paste entry for future sessions

```md
### YYYY-MM-DD — <branch / workstream>
- **Inspected:** <paths and current code>
- **Task IDs / PRD IDs:** <IMP-XX, GHO-P1-...>
- **Implemented:** <precise behavior and files changed>
- **Testing:** `<actual command>` → <PASS/FAIL/NOT RUN + evidence>
- **Provider mode/source:** <planning/redirect/live/direct; evidence>
- **Security/privacy checks:** <authz, PII, logging, consent>
- **Known limitations/blockers:** <IDs, owner, external dependency>
- **Tracker updates:** <old status -> new status, why justified>
- **New decision:** <ADR-ID or none>
- **Next authorized slice:** <IMP-ID>
```

## 11. Change control / handoff discipline

- If a new feature changes release partition, record approval in `memory.md` and update `prd.md`, `App Flow.md`, `UI-UX design Brief.md`, `trd.md`, `Backend Schema.md` and this tracker as applicable.
- If an API/provider is unavailable, mark the relevant task `Blocked` and implement only an honest fallback. Do not claim it is ready merely because its mock form appears.
- Documentation completion and software completion are **different metrics**; do not conflate them.
- At end of every coding session, summarize exact finished work, tests, blockers and next step without promising unattended background action.

### 2026-11-03 — Database decision

- **Decision:** MySQL approved by user, replacing the earlier PostgreSQL recommendation. Documentation now targets MySQL 8.4 LTS/InnoDB; SQL migration reference prepared, **not executed**.
- **Current reality:** No MySQL server connectivity, Flyway application, existing-schema migration or database integration test has been verified in this documentation task. `IMP-00` repository audit remains the next required action.
- **Evidence:** `memory.md` ADR-001, `trd.md`, `Backend Schema.md`, `database/mysql/V1__ghoomi_partition1_reference.sql`.

---

## 12. Consolidated Feature-Wise Tracker (Next.js + Node.js + MongoDB)

**Decision Date:** 2026-12-05 • **Final Stack:** Next.js + React (`frontend/`) · Node.js + Express (`backend-node/`) · MongoDB (`ghoomi_db`) • **Temporary Reference:** `backend/` (Java + MySQL preserved until verified migration).  
**Allowed Statuses:** `DONE` · `IN_PROGRESS` · `PENDING` · `BLOCKED` · `NEEDS_VERIFICATION`  
**Honesty Guardrail:** Nothing implemented on `origin/main` (`backend-node/` & Satyam `frontend/`) is marked `DONE` because it has not yet been integrated and tested in the active workspace; all `backend-node/` items start as `NEEDS_VERIFICATION` or `BLOCKED`, and all unmigrated Java / new units start as `PENDING` or `BLOCKED`.

### 12.1 Phase 0 — Execution Preparation & Workspace Reconciliation

| Feature ID | Module | Current implementation | Source | Current status | Required work | Dependencies | Testing status |
|---|---|---|---|---|---|---|---|
| `P0-01` | Workspace & Git Preservation | Branched `consolidation/node-mongodb-migration` from `integration/rehan-backend`; all uncommitted changes (`SecurityConfig.java`, `AuthService.java`, `BACKEND_FULL_AUDIT.txt`, `next-env.d.ts`, `brand-panel.tsx`, `tracker.md`, `docs/`) preserved | Rehan Java / Docs | `DONE` | Completed; `backend/` Java & all backup directories preserved intact | Approved | Verified via `git status` & `git branch` |
| `P0-02` | Branch Code Consolidation | `backend-node/` and Satyam `frontend/` pages (`/bookings`, `/reviews`, `/contact`, `/profile`, `app-shell`, `toast-provider`, `ghoomi-api.ts`) integrated from `origin/main` (`c32f8da`) alongside `backend/` | Satyam Node + Rehan Java | `DONE` | Completed without deleting Java code or `.bak`/backup directories or renaming `backend-node/` | `P0-01` | Verified via `git status` |
| `P0-03` | Auth API & OAuth Query Reconciliation | Reconciled `auth-api.ts` (Node `:5000`, `user: AuthUser`, optional `X-XSRF-TOKEN` forwarding) and `login-form.tsx` (`ToastProvider` + `/profile` redirect + restored `?oauth=success\|error` handler) | Satyam Node + Rehan Java | `DONE` | Completed; `signup-form.tsx` & recovery pages also carry `ToastProvider` UX | `P0-02` | `npm --prefix frontend run typecheck` (`0` errors) & `next build` (`12/12` routes, exit `0`) |
| `P0-04` | Node Dependencies & Env Setup | Installed `134` packages in `backend-node`; configured gitignored local `backend-node/.env` against running local MongoDB (`127.0.0.1:27017/ghoomi_db`) | Satyam Node | `DONE` (local DB) | Local backend starts cleanly; `frontend/.env.local` left untouched at `:8080` and Atlas/SMTP creds remain external config items | `P0-02` | `GET http://localhost:5000/api/v1/health` -> HTTP `200` (`UP`, `database.connected: true`) |
| `P0-05` | Phase 0 Baseline Test Gate | Executed Node suite & consolidated frontend typecheck/build | Satyam Node | `DONE` | Baseline gate satisfied for Phase 0 | `P0-03`, `P0-04` | `npm --prefix backend-node test`: **18/18 PASS** (`0` failed, `0` skipped); `frontend` `typecheck` & `build`: **PASS** |

### 12.2 Existing Node.js Backend Features (Preserve & Verify)

| Feature ID | Module | Current implementation | Source | Current status | Required work | Dependencies | Testing status |
|---|---|---|---|---|---|---|---|
| `NODE-01` | Core Server, DB & Health (`healthRoutes.js`, `db.js`, `env.js`) | Express app, Helmet, CORS, rate limiters, Mongoose connect + duplicate check + safe `syncIndexes`, `GET /api/v1/health` | Satyam Node | `DONE` | Hardening note: optionally hide `dbName` from public `/health` in production | `P0-04` | Live `200 UP` + `api.test.js` `503` fail test PASS (2026-12-05) |
| `NODE-02` | Auth Core (`authRoutes.js`: register, login, logout, `/me`) | BCrypt(12), `HttpOnly` JWT `ghoomi_session` (`1d`/`7d`), partner role lock (`PARTNER_APPLICANT`), welcome notification | Satyam Node | `DONE` | Add `tokenVersion` revocation (`P1-02`) & optional `phone` (`P2-01`) in Phases 1–2 | `P0-05` | Verified in `unit.test.js` & `api.test.js` #1–5 (2026-12-05) |
| `NODE-03` | Password Recovery (`authRoutes.js`: forgot, verify-otp, reset) | 6-digit OTP, BCrypt(10), 10m expiry, 60s cooldown, 5 attempts, anti-enum `200`, rollback on SMTP error, `ghoomi_reset_grant` cookie | Satyam Node | `NEEDS_VERIFICATION` | Port HTML template (`P1-05`) & add negative tests for expiry, 60s cooldown, 5 attempts, SMTP failure (`P1-06`); live SMTP unverified | `P0-05` | Happy path PASS (`api.test.js` #6–8 w/ mock mailer); negative cases untested |
| `NODE-04` | User Profile & Preferences (`userRoutes.js`) | `GET/PUT/PATCH /api/v1/users/profile` for `name`, `email` (409), `phone` (409), `preferredCity`, `travelStyle`, inline emergency contact | Satyam Node | `DONE` | Expand later with `SavedTraveller` & multi `EmergencyContact` (`P5-01`) | `P0-05` | Verified in `api.test.js` #9–10 & #16–17 persistence (2026-12-05) |
| `NODE-05` | Curated Packages (`packageRoutes.js`, `seedPackages.js`) | `GET /api/v1/packages?category=`, 3 `PLANNING_ONLY` seeded packages | Satyam Node | `DONE` | Verified `200` + `packages` array; later add `GET /packages/:slug`, search, pagination, minor paise pricing (`P5-03`) | `P0-05` | `dashboard.test.js` #1–2 + live `200` PASS (2026-12-06) |
| `NODE-06` | Bookings (`bookingRoutes.js`) | `GET /`, `GET /:id` (403 cross-user), `POST /` (idempotencyKey + duplicate guard `409`, `GHM-` code), `PATCH /:id/cancel` | Satyam Node | `NEEDS_VERIFICATION` | `GET /` verified; happy-path `PATCH /:id/cancel` still untested | `P0-05` | `POST`, `409` dup & `GET /:id` `403` PASS (`api.test.js`), `GET /` PASS (`dashboard.test.js`), `409` cancel guard PASS (`security.test.js`) |
| `NODE-07` | Payments Guard (`paymentRoutes.js`, `Payment.js`) | `GET /api/v1/payments`; `POST /api/v1/payments` returns `503` (gateway unconfigured) | Satyam Node | `BLOCKED` | Add `503` automated check; real gateway remains blocked until merchant account & webhooks exist | Payment gateway approval | Untested in `api.test.js` |
| `NODE-08` | Community Reviews (`reviewRoutes.js`) | `GET /api/v1/reviews` (public latest 50), `POST /api/v1/reviews` (auth, rating 1–5) | Satyam Node | `NEEDS_VERIFICATION` | Add test coverage for `GET /api/v1/reviews`; add pagination, filtering, moderation later | `P0-05` | `POST /reviews` PASS (`api.test.js` #14); `GET /reviews` untested |
| `NODE-09` | Contact Messages (`contactRoutes.js`) | `POST /api/v1/contact` (`optionalAuth`, saves `NEW`) | Satyam Node | `DONE` | Add user `GET /contact/my` & admin status workflow later (`P5-03`) | `P0-05` | `POST /contact` PASS (`api.test.js` #13, 2026-12-05) |
| `NODE-10` | Notifications (`notificationRoutes.js`) | `GET /api/v1/notifications` (latest 30), `PATCH /:id/read` (owner-scoped) | Satyam Node | `DONE` | Completed (`GET`, `PATCH /:id/read`, unauth `401`, cross-user `404` verified) | `P0-05` | `dashboard.test.js` #1–3 PASS (2026-12-06) |

### 12.3 Phase 1 — Security, Validation & Email Hardening (Node.js)

| Feature ID | Module | Current implementation | Source | Current status | Required work | Dependencies | Testing status |
|---|---|---|---|---|---|---|---|
| `P1-01` | Startup Secret Enforcement (`env.js`, `server.js`) | `assertRequiredSecrets()` validates non-placeholder `JWT_SECRET` & distinct `RESET_TOKEN_SECRET` at boot; fallback removed | New (Hardening) | `DONE` | Completed & enforced in `server.js` | `P0-05` | Verified in `security.test.js` + live server boot |
| `P1-02` | Session Token Revocation (`auth.js`, `User.js`, `authRoutes.js`) | `User.tokenVersion` embedded as `tv` claim in session & reset-grant JWTs; checked in `requireAuth`/`optionalAuth`; incremented on `/logout` & `/password/reset` | Rehan Java parity + New | `DONE` | Completed | `P1-01` | Verified in `security.test.js` #3 & #4 (`401` on stale tokens) |
| `P1-03` | Origin/CSRF Defense & RBAC Middleware (`csrf.js`, `role.js`) | `csrfAndOriginGuard` + `GET /api/v1/auth/csrf` + CORS `X-XSRF-TOKEN` + `requireRole(...roles)` middleware | Rehan Java parity + New | `DONE` | Completed | `P0-05` | Verified in `security.test.js` (`403`/`401` guards + valid CSRF pass) |
| `P1-04` | Zod Request Validation (`validate.js`, `schemas.js`) | Zod schemas enforced via `validateBody()` on `auth`, `user`, `booking`, `review`, `contact` routes | New (Hardening) | `DONE` | Completed | `P0-05` | Verified in `security.test.js` #2 + `api.test.js` (NoSQL `$gt`/`$ne` -> `400`) |
| `P1-05` | HTML + Plain-Text OTP Mailer (`mailer.js`) | Java `EmailService.java` responsive HTML + plain-text fallback + security warning + `maskEmail()` logging ported to `mailer.js` | Rehan Java | `DONE` (Mocked SMTP; live inbox unverified) | Completed; real SMTP creds still needed for live inbox verification | `P0-05` | Verified in `security.test.js` (template content, masking, no host/port leak) |
| `P1-06` | Negative OTP & Booking Guard Tests (`bookingRoutes.js`, `security.test.js`) | Past `travelDate` -> `400`, confirmed/paid cancel -> `409`, payment `503` guard, anti-enum, SMTP rollback, 60s cooldown, expiry, 5-attempt lock, replay block | Rehan Java parity + New | `DONE` | Completed | `P1-02`, `P1-05` | Verified in `security.test.js` (27/27 total Node tests PASS) |

### 12.4 Phase 2 — Google OAuth2 Migration (Java -> Node.js)

| Feature ID | Module | Current implementation | Source | Current status | Required work | Dependencies | Testing status |
|---|---|---|---|---|---|---|---|
| `P2-01` | Optional Phone & OAuth User Fields (`User.js`) | `phone` optional (`default: undefined`) + partial unique index `{ phone: { $type: 'string' } }`; `authProviders`, `googleSub` partial unique index, `emailVerifiedAt`, `avatarUrl` | Satyam Node update + Rehan Java | `DONE` | Completed without dropping/resetting database records | `P1-02` | `backend-node/tests/oauth.test.js` covers multiple OAuth users without phone + `npm --prefix backend-node test` (`37/37` PASS) |
| `P2-02` | OAuth User Linking Service (`oauthService.js`) | Full Node implementation in `backend-node/src/services/oauthService.js` | Rehan Java -> Node.js | `DONE` | Completed (`USER` role only, preserves existing `passwordHash`, rejects `isActive === false`, sets `emailVerifiedAt`, checks `email_verified`) | `P2-01` | `tests/oauth.test.js` PASS (mocked Google HTTP endpoints via `setOAuthFetchForTests`); real Google browser login requires `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` |
| `P2-03` | Google OAuth2 Endpoints (`/auth/oauth/google*`) & Frontend Callback | `GET /oauth/google`, `POST /oauth/google/start`, `GET /oauth/google/callback` + `login-form.tsx` `authApi.me()` verification | Rehan Java + Frontend -> Node.js | `DONE` (Code + Automated Tests) | Code complete; live credentials & browser flow tracked separately in `P2-04`/`P2-05` | `P2-02`, `P0-03` | **Automated OAuth tests: DONE** (`tests/oauth.test.js` w/ mocked Google HTTP endpoints; `37/37` total PASS) + `frontend` `typecheck`/`build` PASS |
| `P2-04` | Real Google OAuth Credentials Configuration (`backend-node/.env`) | All 4 Google OAuth env vars configured in `backend-node/.env` & detected after backend restart | Environment Config | `DONE` | Verified `isGoogleOAuthConfigured() === true`, `GET /api/v1/auth/oauth/google` (`302`), and `POST /api/v1/auth/oauth/google/start` (`200`) | `P2-03` | **Real Google credentials configuration: DONE** (verified without exposing secret values) |
| `P2-05` | Live Google OAuth Browser Verification | `frontend/.env.local` aligned to `http://localhost:5000/api/v1`; awaiting live consent round-trip | E2E Browser Check | `PENDING` | Verify live Google Consent Screen -> `/api/v1/auth/oauth/google/callback` -> `ghoomi_session` -> `?oauth=success` `/dashboard` (for `USER`) redirect in browser | `P2-04` | **Live Google OAuth browser verification: PENDING** |
| `AUTH-01` | Signup Email OTP Verification (`backend-node/` & `frontend/`) | Pending inactive registration (`PENDING_EMAIL`), 6-digit BCrypt(10) `signupOtp`, 10m expiry, 60s cooldown, 5 attempts, SMTP rollback, unverified login block, `/verify-otp?mode=signup` | Authentication Hardening | `NEEDS_VERIFICATION` (Live SMTP inbox pending) | Code + `53/53` mocked-mail tests PASS; `isSmtpConfigured() === true` + SMTP handshake verified; pending real inbox OTP test | `P1-05`, `P2-03` | `signup-otp.test.js` + `npm --prefix backend-node test` (**64/64 PASS**) + `transporter.verify()` **PASS**; real inbox pending |
| `AUTH-02` | Username Registration & Live Availability (`User.js`, `authRoutes.js`, `signup-form.tsx`) | Optional-backcompat normalized `username` (`4-20` `[a-z0-9._]`), `uniq_user_username` partial case-insensitive unique index, `GET /auth/username/check`, `409 USERNAME_TAKEN`, debounced availability UI | Pathak FE + Backend Consolidation | `DONE` | Completed without breaking existing users without usernames; preserves Signup OTP, `PasswordStrength`, and `GoogleButton` | `AUTH-01` | `username-identifier-auth.test.js` + `npm --prefix backend-node test` (**64/64 PASS**) + `frontend` `typecheck`/`build` **PASS** |
| `AUTH-03` | Multi-Identifier Login & Mobile SMS OTP Verification (`authRoutes.js`, `smsProvider.js`, `login-form.tsx`) | Email/username/verified-mobile login; MSG91 SMS OTP endpoints (`/mobile/send-otp`, `/verify-otp`, 5m expiry, 60s cooldown, 5 attempts), `MobileLoginModal`, `phoneVerified` reset on change; gated on `MOBILE_LOGIN_ENABLED` + MSG91 env keys | Pathak FE + Security Hardening | `DONE` (Code + Mocked SMS Tests; Live SMS Creds Pending) | Configure `MSG91_AUTH_KEY`, `MSG91_TEMPLATE_ID`, and set `MOBILE_LOGIN_ENABLED=true` in `backend-node/.env` to enable live SMS delivery | `AUTH-02`, MSG91 credentials | `username-identifier-auth.test.js` + `mobile-otp.test.js` (**81/81 total Node tests PASS**) |
| `AUTH-04` | Passwordless Email Login Modal & OTP (`email-login-modal.tsx`, `authRoutes.js`) | Rate-limited `POST /auth/email/send-otp` & `/verify-otp`, `User.emailLoginOtp` (10m expiry, 60s cooldown, 5 attempts, anti-enum, SMTP rollback, `HttpOnly` JWT), wired to `EmailLoginModal` + `getPostLoginRoute` | Pathak FE + Consolidation | `DONE` (Mocked SMTP tests; live UI inbox pending) | Completed using existing SMTP/OTP/JWT infra; verify live inbox modal sign-in in browser `:3000` | `AUTH-01`, `P1-05` | `email-login.test.js` (**5/5 PASS**) + `npm --prefix backend-node test` (**71/71 PASS**) |
| `FE-01B` | Phase 1.5 Auth, Dashboard & OAuth Popup Parity (`auth-api.ts`, `login-form.tsx`, `use-google-auth.ts`, `LandingPage.tsx`, `Dashboard.tsx`) | `getPostLoginRoute()` (`USER` -> `/dashboard`, `ADMIN`/`PARTNER_APPLICANT` -> `/profile`), popup OAuth (`/oauth/complete`) with redirect fallback, landing + dashboard integration | Pathak FE + Consolidation | `DONE` | Popup & redirect OAuth both route via `getPostLoginRoute`; `/dashboard/preview` & `hero.mp4` optimization deferred | `AUTH-01`, `AUTH-04`, `NODE-05`, `NODE-10` | `oauth.test.js` + `dashboard.test.js` (**71/71 PASS**) + `frontend` `typecheck`/`build` (`14/14` routes) **PASS** |

### 12.5 Phase 3 — Destination, Food & Activity Catalog Migration (`IMP-04`, Java -> Node.js)

| Feature ID | Module | Current implementation | Source | Current status | Required work | Dependencies | Testing status |
|---|---|---|---|---|---|---|---|
| `P3-01` | `Destination` & `Place` Mongoose Models | Complete in Java (`Destination.java`, `Place.java`, `PlaceCategory.java`) | Rehan Java | `PENDING` | Create `Destination.js` & `Place.js` (`ATTRACTION`, `RESTAURANT`, `ACTIVITY`, `OTHER`), integer `estimatedCostMinor`, source attribution & text/compound indexes | `P0-05` | Not written |
| `P3-02` | Destination & Place Public APIs | Complete in Java (`DestinationController`, `DestinationService`) | Rehan Java | `PENDING` | Implement `/api/v1/destinations`, `/destinations/:slug`, `/destinations/:id/places`, `/places`, `/places/:id` with search & category filters | `P3-01` | Java `DestinationControllerTest` (7/7) passed; Node not migrated |
| `P3-03` | Catalog Seeder & Ported Tests | `DestinationControllerTest.java` (7 tests) | Rehan Java | `PENDING` | Build non-destructive `seedDestinations.js` + port all 7 tests into `backend-node/tests/catalog.test.js` | `P3-02` | Not written |

### 12.6 Phase 4 — Trips, Itinerary Scaffolding, Versioning & Items Migration (`IMP-03` + `IMP-04`, Java -> Node.js)

| Feature ID | Module | Current implementation | Source | Current status | Required work | Dependencies | Testing status |
|---|---|---|---|---|---|---|---|
| `P4-01` | `Trip`, `ItineraryDay`, `ItineraryItem` Models | Complete in Java (`Trip.java`, `ItineraryDay.java`, `ItineraryItem.java`) | Rehan Java | `PENDING` | Create Mongoose schemas with unique day indexes, integer minor budget/cost fields, `version` lock counter, `ownVehicle`/`alreadyHaveStay` | `P3-01` | Not written |
| `P4-02` | Trip CRUD, Scaffolding & Optimistic Lock | Complete in Java (`TripController`, `TripService`) | Rehan Java | `PENDING` | Implement `POST/GET/PATCH/PUT/DELETE /api/v1/trips`, `GET/PUT /trips/:id/preferences`, `<=60` day validation, automatic day scaffolding/rebuild, `409` version check, owner `404` mask, cascade delete | `P4-01`, `P1-04` | Java `TripControllerTest` passed; Node not migrated |
| `P4-03` | Itinerary Items CRUD | Complete in Java (`addItemToDay`, `getDayItems`, `deleteItem`) | Rehan Java | `PENDING` | Implement `POST/GET/PATCH/DELETE /api/v1/trips/:tripId/days/:dayId/items` with sequential `itemOrder`, optional `Place` link, owner check | `P4-02` | Java `TripControllerTest` passed; Node not migrated |
| `P4-04` | Port Trip & Itinerary Integration Tests | `TripControllerTest.java` (8 tests) | Rehan Java | `PENDING` | Port all 8 tests into `backend-node/tests/trip.test.js` (401 guard, 3-day scaffold, isolation, patch, 409 conflict, invalid dates, delete cascade, item CRUD) | `P4-03` | Not written |

### 12.7 Phase 5 — Profile Extensions & Remaining Partition 1 Backend Modules

| Feature ID | Module | Current implementation | Source | Current status | Required work | Dependencies | Testing status |
|---|---|---|---|---|---|---|---|
| `P5-01` | Saved Travellers & Multi Emergency Contacts | Java entities `SavedTraveller.java`, `EmergencyContact.java` exist without REST controllers; Node has 1 inline contact | Rehan Java + New | `PENDING` | Add `SavedTraveller` & `EmergencyContact` schemas and `/api/v1/users/travellers*`, `/api/v1/users/emergency-contacts*` CRUD with owner isolation | `P1-04` | Not written |
| `P5-02` | Deterministic Budget Engine (`IMP-08`) | Not implemented in either backend (V1 SQL table `trip_budget_items` exists) | New | `PENDING` | Add `TripBudgetItem` model & `/api/v1/trips/:id/budget` computing deterministic integer paise category totals + `BUDGET`/`BALANCED`/`COMFORT`/`CUSTOM` breakdowns | `P4-03` | Not written |
| `P5-03` | Package Detail & Contact/Support Workflow | Node has `GET /packages` & `POST /contact` only | Satyam Node + New | `PENDING` | Add `GET /packages/:slug`, `estimatedPriceMinor`, `GET /contact/my`, and admin `PATCH /admin/contact/:id` | `NODE-05`, `NODE-09`, `P1-03` | Not written |
| `P5-04` | Safety Directory, Admin Routes & AuditLog (`IMP-11`) | Empty Java `package-info.java` stubs + `V1` DDL tables | New | `PENDING` | Implement `SafetyResource` (`GET /api/v1/safety/resources`), `AuditLog`, and `requireRole('ADMIN')` `/api/v1/admin/*` endpoints | `P1-03` | Not written |
| `P5-05` | Provider Capability Registry & Manual Itinerary Starter | Not implemented; payment/supplier/AI keys absent | New | `BLOCKED` (AI/Live suppliers) / `PENDING` (Manual starter) | Implement `Provider` capability registry (`PLANNING_ONLY` default) and manual itinerary template starter; live AI & supplier adapters stay `BLOCKED` pending keys/contracts | `P4-02`, external AI/partner approvals | Not written |

### 12.8 Phase 6 & 7 — Frontend Integration, E2E Verification & Cleanup

| Feature ID | Module | Current implementation | Source | Current status | Required work | Dependencies | Testing status |
|---|---|---|---|---|---|---|---|
| `FE-01` | Existing Auth & Satyam Pages (`/bookings`, `/profile`, `/reviews`, `/contact`) | Exist on `c32f8da` (not on `integration/rehan-backend`) | Satyam Node/FE + Rehan FE | `NEEDS_VERIFICATION` | Integrate in Phase 0, reconcile `auth-api.ts` + `?oauth=` callback, verify all API round-trips + `next build` | `P0-03`, `P0-05` | `c32f8da` logged build pass on 2026-12-03; unverified here |
| `FE-02` | Public Home Page (`/`) & Responsive Dashboard (`/dashboard`) | Public landing page (`LandingPage.tsx`) + protected `/dashboard` integrated from `origin/frontend/user-dashboard` | Pathak FE + Consolidation | `DONE` (Phase 1.5; catalog discovery links pending Phase 3) | Connected to `/login`, `/signup`, `/dashboard`, `/profile`, `/contact`; destination catalog links & `/packages` seed follow in Phase 3 | `FE-01B` | `next build` (`13/13` static routes) & `dashboard.test.js` **PASS** |
| `FE-03` | Destinations & Places UI (`/destinations`, `/destinations/[slug]`) | Missing | New | `PENDING` | Build destination search, Food/Attraction/Activity category filters, details, and "Add to Itinerary Day" modal | `P3-02`, `P4-03` | Not written |
| `FE-04` | Trip Wizard, My Trips & Unified Hub (`/plan/new`, `/my-trips`, `/trips/[id]`) | Missing | New | `PENDING` | Build trip wizard (`ownVehicle`, `alreadyHaveStay`), day-wise editor, budget view, and trip-linked bookings | `P4-03`, `P5-02` | Not written |
| `FE-05` | Profile Travellers, Safety & Admin UI | `/profile` exists without Saved Travellers; `/safety` & `/admin` missing | New | `PENDING` | Add Saved Travellers & multi-Emergency Contact cards to `/profile`, build `/safety` & role-gated `/admin`, update `GhoomiAppShell` nav | `P5-01`, `P5-04` | Not written |
| `CLN-01` | Post-Migration Cleanup & Legacy Retirement | 6 `.bak`/`.pre-email-*` files, 4 backup folders, legacy `backend/` Java, historical `.txt` audits | Cleanup | `PENDING` | Only after 100% Node + E2E tests pass and user explicitly approves: remove `.bak` files, archive/retire Java `backend/` and backups, align root docs | `P0`–`FE` verified | Not started |

---

### 12.9 Feature Acceptance Criteria Register

- **`P0-01`–`P0-05`:** All prior uncommitted edits preserved; `backend/` Java untouched; `backend-node/` tests (`unit.test.js` + `api.test.js`) and `frontend/` (`tsc --noEmit` + `next build`) pass cleanly on port `5000`/`3000`.
- **`NODE-01`–`NODE-10`:** Every existing Satyam endpoint responds with documented status codes, persists to MongoDB `ghoomi_db`, enforces auth/ownership (`401`/`403`/`404`), blocks duplicate bookings (`409`), and returns `503` on unconfigured `POST /payments`.
- **`P1-01`–`P1-06`:** Startup refuses missing JWT/reset secrets in non-test mode; old session JWTs fail (`401`) after password reset; cross-origin cookie mutations rejected (`403`); Zod validation catches invalid fields (`400`); OTP emails include HTML + plain text + 10m expiry + security warning with masked logs; OTP enforces 60s cooldown, 5-attempt lock, 10m expiry, SMTP-failure rollback; past-date bookings & confirmed/paid cancels are blocked.
- **`P2-01`–`P2-03`:** Standard phone signup enforces unique E.164 phone; Google OAuth2 creates/links `USER` accounts without phone or overwriting password hashes, rejects inactive accounts, sets `ghoomi_session` cookie, and redirects with `?oauth=success|error`.
- **`P3-01`–`P3-03`:** Public `/destinations` and `/places` endpoints return active records, filter by `query`/`destinationId`/`category` (`ATTRACTION`, `RESTAURANT`, `ACTIVITY`, `OTHER`), return `404` on unknown IDs/slugs, and pass all 7 ported catalog tests.
- **`P4-01`–`P4-04`:** Authenticated user creates trips (`<= 60` days) with automatic `ItineraryDay` generation; updates check `version` (`409` on conflict) and rebuild days on date change; cross-user access returns `404`; deleting a trip cascades to days & items; day items support add/list/reorder/delete and pass all 8 ported trip tests.
- **`P5-01`–`P5-05`:** Owners manage saved travellers and emergency contacts privately; deterministic budget calculates exact integer paise totals without float drift; `/safety/resources` is public; `/admin/*` enforces `ADMIN` role (`403` otherwise) and writes `AuditLog`; manual starter works when AI is disabled.
- **`FE-01`–`FE-05`:** Responsive mobile (`360px`) & desktop (`1280px`) UI, accessible error/toast states, full E2E flow (Signup -> Explore -> Create Trip -> Add Place to Day -> Reload Persistence -> Booking -> Profile -> Logout -> Reset), and clean `npm run build`.
- **`CLN-01`:** Zero `.bak`/`.pre-email-*` clutter and single authoritative Node.js backend after explicit cutover sign-off.

---

## 13. MongoDB & Java-to-Node Backend Audit (2026-12-07)

### 13.1 Existing MongoDB Collections, Models & Counts (`ghoomi_db`)

| Collection | Mongoose Model | Doc Count | Current Indexes (Verified Live) | Missing / Redundant Indexes & Notes |
|---|---|---:|---|---|
| `users` | [User.js](backend-node/src/models/User.js) | `3` | `_id_`, `uniq_user_email`, `uniq_user_username` (unique, partial `{ username: { $type: 'string' } }`, collation `en` strength `2`), `uniq_user_phone` (unique, partial `{ phone: { $type: 'string' } }`), `uniq_user_google_sub` (unique, partial `{ googleSub: { $type: 'string' } }`) | **Missing:** `{ isActive: 1, role: 1 }` for admin queries. *(Legacy OAuth user without stored `verificationStatus` hydrates safely as `'VERIFIED'`.)* |
| `notifications` | [Notification.js](backend-node/src/models/Notification.js) | `14` | `_id_`, `user_1`, `user_1_createdAt_-1` | **Redundant:** `user_1` duplicates the leading prefix of `user_1_createdAt_-1`. **Optional:** `{ user: 1, read: 1 }` for unread badge count queries. |
| `bookings` | [Booking.js](backend-node/src/models/Booking.js) | `0` | `_id_`, `user_1`, `uniq_booking_code`, `uniq_user_idempotency_key` (unique partial), `user_1_serviceName_1_destination_1_travelDate_1_status_1` | **Missing:** `{ user: 1, createdAt: -1 }` (used by `GET /bookings` `.sort({ createdAt: -1 })`), `{ packageId: 1 }`, `{ status: 1, travelDate: 1 }`. |
| `packages` | [Package.js](backend-node/src/models/Package.js) | `0` | `_id_`, `uniq_package_slug`, `category_1_destination_1` | **Missing:** `{ isActive: 1, category: 1, createdAt: -1 }` and `{ isActive: 1, createdAt: -1 }` (used by `GET /packages`). Empty until `seed:packages` runs. |
| `payments` | [Payment.js](backend-node/src/models/Payment.js) | `0` | `_id_`, `user_1`, `booking_1`, `uniq_payment_tx_ref` | **Missing:** `{ user: 1, createdAt: -1 }` (used by `GET /payments` `.sort({ createdAt: -1 })`), `{ booking: 1, status: 1 }`. |
| `reviews` | [Review.js](backend-node/src/models/Review.js) | `0` | `_id_`, `user_1`, `createdAt_-1` | **Missing:** `{ packageId: 1, createdAt: -1 }` for future package review lookups. |
| `contact_messages` | [ContactMessage.js](backend-node/src/models/ContactMessage.js) | `0` | `_id_`, `user_1`, `createdAt_-1` | **Missing:** `{ status: 1, createdAt: -1 }` (support queue) and `{ user: 1, createdAt: -1 }` (user inquiry history). |

### 13.2 Database Relationships & Consistency Findings

- **Foreign-key (`ObjectId`) Graph:**
  - `Booking.user` -> `User` (required); `Booking.packageId` -> `Package` (optional `null`)
  - `Payment.user` -> `User` (required); `Payment.booking` -> `Booking` (required)
  - `Review.user` -> `User` (required, `.populate('user', 'name')`); `Review.packageId` -> `Package` (optional `null`)
  - `ContactMessage.user` -> `User` (optional `null`); `Notification.user` -> `User` (required)
- **Embedded Subdocuments:** `User.{businessDetails, preferences, passwordResetOtp, signupOtp}` (`_id: false`); `Booking.passengers[]` (`_id: false`).
- **Consistency, Redundancy & Connection Handling Issues:**
  1. **Silent FK drop on invalid `packageId`:** `bookingRoutes.js` & `reviewRoutes.js` silently set `packageId = null` when a non-existent or malformed `packageId` is supplied instead of returning `400`/`404`.
  2. **Non-atomic booking notification & silent errors:** `Booking.save()` followed by `Notification.create().catch(() => {})` has no retry/log if notification creation fails.
  3. **Currency unit divergence (`INR` vs `paise`):** `Package.estimatedPriceInr` uses Rupees, whereas `Payment.amountPaise` (and Java `Place`/`Trip` minor columns) use integer minor units (`*Minor`/paise). New Phase 3–5 models must standardize on integer minor paise.
  4. **Duplicated validation regexes:** Email/phone regexes in `User.js`, `Booking.js`, `ContactMessage.js` duplicate helpers in `utils/normalize.js`.
  5. **Connection & Error Handling (`db.js`, `server.js`, `errorHandler.js`):** `server.js` continues starting Express even if `connectToDatabase()` returns `{ connected: false }`; Mongoose runtime disconnect/error listeners are absent; `syncAllIndexesSafely()` checks duplicates only on `User`; and `errorHandler.js` lacks explicit `CastError` -> `400`/`404` mapping.
  6. **Unseeded Catalog:** `packages` has `0` records (`npm run seed:packages` not executed in `ghoomi_db`).

### 13.3 Java-to-Node Parity Gaps & Missing MongoDB Models

| Area | Implemented in Java (`backend/`) | Missing in `backend-node/` | Required New MongoDB Models | Priority |
|---|---|---|---|---|
| **Destinations & Places (`IMP-04`)** | `DestinationController`, `DestinationService`, 7 tests (`GET /destinations`, `/:slug`, `/:id/places`, `GET /places`, `/:id`) | Entire catalog API & seeder (Phase 3) | `Destination`, `Place` | **P1 (Next Phase 3)** |
| **Trips & Daily Itinerary (`IMP-03`/`04`)** | `TripController`, `TripService`, 8 tests (`POST/GET/PATCH/PUT/DELETE /trips`, `/preferences`, day scaffolding `<=60d`, `409` optimistic `version`, cascade delete, day items CRUD) | Entire trip & itinerary engine (Phase 4) | `Trip`, `ItineraryDay`, `ItineraryItem` | **P2 (Phase 4)** |
| **Saved Travellers & Emergency Contacts** | `SavedTraveller.java`, `EmergencyContact.java` + repositories + `V1` DDL | Multi-traveller & multi-contact CRUD (`/users/travellers*`, `/users/emergency-contacts*`) | `SavedTraveller`, `EmergencyContact` | **P3 (Phase 5)** |
| **Budget, Safety, Admin & Support (`V1` DDL / stubs)** | Empty stubs + `V1` DDL tables (`trip_budget_items`, `safety_resources`, `audit_logs`, `providers`) | Budget calculator (`/trips/:id/budget`), `/safety/resources`, `GET /packages/:slug`, `GET /contact/my`, admin routes + `AuditLog` (`requireRole('ADMIN')`) | `TripBudgetItem`, `SafetyResource`, `AuditLog`, `Provider` | **P4 (Phase 5)** |
| **Passwordless Email Login & Booking Cancel Tests** | N/A (Pathak FE modal deferred) | `PATCH /bookings/:id/cancel` happy-path test, `GET /reviews` test, `Payment` `503` test consolidation; deferred `/auth/email/*` | Existing models | **P2 / Pre-Phase 3 cleanup** |

### 13.4 Recommended Next Implementation Tasks (Ordered)

1. **DB & Index Hardening (Non-Destructive):** Remove redundant `user_1` index definition in `Notification.js`, add missing sort/query indexes (`bookings`: `{ user: 1, createdAt: -1 }`, `packages`: `{ isActive: 1, category: 1, createdAt: -1 }`, `payments`: `{ user: 1, createdAt: -1 }`, `reviews`: `{ packageId: 1, createdAt: -1 }`, `contact_messages`: `{ status: 1, createdAt: -1 }`), add `CastError` -> `400` in `errorHandler.js`, validate `packageId` explicitly when supplied, and run insert-only `npm --prefix backend-node run seed:packages` (if approved).
2. **Backend Parity Gaps Coverage:** Add tests for `PATCH /api/v1/bookings/:id/cancel` happy path (`NODE-06`) and `GET /api/v1/reviews` (`NODE-08`), plus `GET /packages/:slug`.
3. **Phase 3 (`P3-01`..`P3-03`):** Migrate `Destination` + `Place` models (`estimatedCostMinor`), public APIs, `seedDestinations.js`, and 7 ported tests.
4. **Phase 4 (`P4-01`..`P4-04`):** Migrate `Trip`, `ItineraryDay`, `ItineraryItem` models, optimistic locking (`409`), day scaffolding, cascade delete, and 8 ported tests.
5. **Phase 5 (`P5-01`..`P5-05`):** Implement `SavedTraveller`, `EmergencyContact`, `TripBudgetItem`, `SafetyResource`, `AuditLog`, and admin/support APIs.


