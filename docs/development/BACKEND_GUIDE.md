# GHOOMI — Backend Development Guide (`backend-node/`)

**Runtime:** Node.js + Express (`CommonJS`) + Mongoose (`ghoomi_db`) on port `5000`  
**Legacy Reference:** `backend/` (Java 21 / Spring Boot) — read-only migration reference; do not modify `SecurityConfig.java`, `AuthService.java`, or `BACKEND_FULL_AUDIT.txt`.

---

## 1. Setup, Environment & Run Commands

```bash
# Install dependencies
npm --prefix backend-node install

# Copy env template (never commit backend-node/.env)
# Windows PowerShell: Copy-Item backend-node/.env.example backend-node/.env

# Seed 3 starter PLANNING_ONLY packages & 6 Indian destinations / 12 places (insert-only)
npm --prefix backend-node run seed:packages
npm --prefix backend-node run seed:destinations

# Run dev server (port 5000) / production start / automated tests
npm --prefix backend-node run dev
npm --prefix backend-node start
npm --prefix backend-node test
```

### Required `backend-node/.env` Keys
- **Core & Secrets (Validated at boot by `assertRequiredSecrets()` in `src/config/env.js`):**
  - `PORT=5000`, `NODE_ENV=development`, `MONGODB_URI=` (`ghoomi_db`), `TRUST_PROXY=false` *(set `1`/hop count only behind trusted reverse proxy)*
  - `JWT_SECRET=` (`>=32` non-placeholder chars in non-test mode; pinned `HS256`)
  - `RESET_TOKEN_SECRET=` (`>=32` chars, **strictly different** from `JWT_SECRET`; pinned `HS256`)
  - `JWT_EXPIRES_IN=7d`, `CORS_ALLOWED_ORIGINS=http://localhost:3000`, `COOKIE_SECURE=false`
- **SMTP Mailer (`src/utils/mailer.js`):** `SMTP_HOST`, `SMTP_PORT=587`, `SMTP_SECURE=false`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`
- **Google OAuth2 (`src/services/oauthService.js`):** `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_OAUTH_REDIRECT_URI=http://localhost:5000/api/v1/auth/oauth/google/callback`, `OAUTH2_FRONTEND_REDIRECT_URI=http://localhost:3000/login`
- **MSG91 SMS OTP (`src/utils/smsProvider.js`):** `SMS_PROVIDER=msg91`, `MSG91_AUTH_KEY`, `MSG91_TEMPLATE_ID`, `MSG91_SENDER_ID=GHOOMI`, `MSG91_API_BASE_URL=https://control.msg91.com/api/v5/otp`, `MOBILE_LOGIN_ENABLED=false` *(keep `false` until live MSG91 creds & flow are ready)*.

---

## 2. Module Layout & Endpoints (`/api/v1`)

| Module | File | Endpoints & Behavior |
|---|---|---|
| **Health** | `src/routes/healthRoutes.js` | `GET /health` (`200` DB connected / `503` degraded), `GET /health/live` (process liveness), `GET /health/ready` (`pingDatabase()` readiness) |
| **Auth** | `src/routes/authRoutes.js` | `GET /csrf`, `GET /username/check`, `POST /register`, `/signup/verify-otp`, `/signup/resend-otp`, `/login` (email/username/verified mobile; TOTP challenge if MFA enabled), `/mfa/{status,setup,enable,verify,recovery,disable}`, `/email/send-otp`, `/email/verify-otp`, `/mobile/send-otp`, `/mobile/verify-otp` (`403` when `MOBILE_LOGIN_ENABLED=false`), `/logout`, `GET /me`, `/password/forgot`, `/password/verify-otp`, `/password/reset`, `GET /oauth/google`, `POST /oauth/google/start`, `GET /oauth/google/callback` |
| **Users & Safety Book** | `src/routes/userRoutes.js` | `GET/PUT/PATCH /users/profile` (supports `name`, normalized unique `username` with `409 USERNAME_TAKEN`, optional `phone` resetting `phoneVerified`, `preferences`, `businessDetails`; blocks direct unverified email swap); `POST /users/email/change-challenge`, `/email/change-request`, `/email/change-verify` (local password or Google 5m fresh-session + step-up OTP); `POST /users/phone/send-otp`, `/phone/verify-otp`; `/users/travellers*`, `/users/emergency-contacts*` |
| **Packages** | `src/routes/packageRoutes.js` | `GET /packages` (`?category=`), `GET /packages/:slug` (returns `estimatedPriceMinor` + `estimatedPriceInr`) |
| **Catalog (Ph 3)** | `src/routes/catalogRoutes.js` | `GET /destinations` (`?q=&page=&size=&sort=`), `GET /destinations/:slug`, `GET /destinations/:id/places` (`?category=`), `GET /places` (`?q=&category=&destinationId=`), `GET /places/:id` |
| **Trips & Budget (Ph 4–5)** | `src/routes/tripRoutes.js` | `GET/POST /trips`, `GET/PATCH/DELETE /trips/:id` (cascade delete + `409` optimistic locking + bounded `preferences`), `PATCH /trips/:id/preferences`, `GET/POST /trips/:id/days/:dayId/items`, `PATCH/DELETE .../items/:itemId`, `GET/POST /trips/:id/budget`, `PATCH/DELETE /trips/:id/budget/:itemId` (`computeTripBudgetSummary`) |
| **Bookings** | `src/routes/bookingRoutes.js` | `GET /`, `GET /:id` (`403` cross-user), `POST /` (`idempotencyKey` per-user `200` `idempotentReplay` on identical sequential/concurrent retries, `409 IDEMPOTENCY_KEY_MISMATCH` on parameter mismatch, `409` on duplicate active trip, `resolveOptionalPackageId`, server-derived `totalAmountMinor`, past `travelDate` `400`), `PATCH /:id/cancel` (`409` on confirmed/paid) |
| **Reviews** | `src/routes/reviewRoutes.js` | `GET /reviews` (public latest 50), `POST /reviews` (`requireAuth`, `resolveOptionalPackageId`) |
| **Contact** | `src/routes/contactRoutes.js` | `POST /contact` (`optionalAuth`), `GET /contact/my` (`requireAuth`) |
| **Notifications** | `src/routes/notificationRoutes.js` | `GET /notifications`, `PATCH /:id/read` (owner isolation) |
| **Wishlist** | `src/routes/wishlistRoutes.js` | `requireAuth + csrfAndOriginGuard` (`wishlist_items`): `GET /wishlist` (`?itemType=&limit=`), `POST /wishlist` (`{ itemType, targetId }` verified active; `201` created / `200` `alreadySaved: true` duplicate guard), `DELETE /wishlist/:itemType/:targetId` (`400`/`404` owner isolation) |
| **Payments** | `src/routes/paymentRoutes.js` | `GET /payments`, `POST /payments` (`503` gateway disabled) |
| **Safety (Ph 5)** | `src/routes/safetyRoutes.js` | `GET /safety/resources` (public; idempotently seeds 4 default India national emergency resources) |
| **Admin & Audit (Ph 5)** | `src/routes/adminRoutes.js` | `requireAuth + requireRole('ADMIN') + adminLimiter` (15m step-up `iat` on mutations, peer-admin protection, IP/UA `AuditLog`): `GET /admin/audit-logs`, `GET /admin/users`, `PATCH /admin/users/:id/status`, `GET /admin/contacts`, `PATCH /admin/contact/:id`, `GET /admin/providers`, `PATCH /admin/providers/:code` |
| **Providers (Ph 5)** | `src/routes/providerRoutes.js` | `GET /providers` (public registry, 7 `PLANNING_ONLY` seeded), `POST /providers/manual-starter` (`requireAuth`) |

---

## 3. Shared Security & Validation Patterns

- **Layered Architecture (`src/`):** Routes in `src/routes/*.js` declare HTTP endpoints and wire middleware + Zod validators (`src/validators/*.js`) directly to controllers (`src/controllers/*.js`) and domain services (`src/services/{oauthService,otpService,tripService}.js`). Keep `src/utils/schemas.js` as a thin compatibility barrel for existing callers.
- **Wishlist Contract (`src/controllers/wishlistController.js`, `src/validators/wishlistValidators.js`):** Supports `PACKAGE` (`Package.isActive: true`), `DESTINATION` (`Destination.active: true`), and `PLACE` (`Place.active: true`) targets. Enforces canonical 24-hex ObjectId validation (`400`), rejects missing/inactive catalog targets (`404`), hydrates saved summaries in batch without N+1 queries, prevents duplicates via per-user lookup + `uniq_user_wishlist_item` (`E11000` race returns `200 alreadySaved: true`), and isolates reads/deletes strictly to `{ user: req.user._id }`.
- **Shared Services & Utilities (`src/services/*`, `src/utils/*`):** Reuse `dispatchUserOtp()`, `generateOtpRecord()`, `getCooldownRemainingSeconds()`, `verifyUserOtpField()` (`otpService.js`), `parseDateUtc()`, `validateDateRange()`, `buildDayScaffolding()`, `formatTrip()` (`tripService.js`), `sendSuccess()` / `sendError()` / `isValidObjectId()` (`apiResponse.js`), and `escapeRegex()` / `parsePagination()` (`queryHelpers.js`). Never log raw OTPs, passwords, SMTP credentials, or `MSG91_AUTH_KEY`; log masked targets via `maskEmail()` / `maskPhone()`.
- **Rate Limits (`src/middleware/rateLimiters.js`):** `authLimiter` (`25`/15m), `otpLimiter` (`10`/15m), `adminLimiter` (`60`/15m), `apiLimiter` (`200`/15m) — relaxed only when `NODE_ENV=test` at module load; defaults to `MemoryStore` for single-instance deployment and accepts a pluggable `storeFactory(bucket)` hook (for `rate-limit-redis` + `REDIS_URL`) before horizontal scaling.
- **CSRF & JWT (`src/middleware/csrf.js`, `src/middleware/auth.js`):** Cookie-authenticated mutations require `XSRF-TOKEN` + `X-XSRF-TOKEN` unconditionally (`SESSION_COOKIE`, `RESET_GRANT_COOKIE`, `MFA_CHALLENGE_COOKIE`); `setSessionCookie`, `setMfaChallengeCookie` & `setResetGrantCookie` emit `XSRF-TOKEN`; JWT sign & verify pin `HS256`.
- **Observability & Shutdown (`src/middleware/requestId.js`, `src/middleware/errorHandler.js`, `src/server.js`):** Attaches sanitized `X-Request-Id` correlation headers, masks PII/URIs/JWTs via `sanitizeLogText()` in error logs, bounds HTTP socket timeouts, and gracefully drains HTTP + MongoDB connections on `SIGTERM`/`SIGINT`.
- **Validation & Integrity (`src/validators/*`, `src/utils/{normalize,packageRef,budgetCalc}.js`):** All mutation bodies go through `validateBody(zodSchema)` (bounded `Trip.preferences`). Central `errorHandler.js` maps Mongoose `CastError` -> `400` and payload limit overflow -> `413`.
- **Test Suites (`backend-node/tests/`):** 21 automated suites (`api`, `architecture-layers`, `auth-otp-oauth-fixes`, `catalog`, `dashboard`, `db-hardening`, `e2e-user-journeys`, `email-login`, `frontend-security-runtime`, `mobile-otp`, `oauth`, `pathak-integration`, `phase5`, `production-readiness`, `security`, `security-remediation`, `signup-otp`, `trip`, `unit`, `username-identifier-auth`, `wishlist` — **`170/170` passing**).
