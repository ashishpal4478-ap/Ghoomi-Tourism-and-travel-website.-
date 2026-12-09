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
| **Health** | `src/routes/healthRoutes.js` | `GET /health` (`200` DB connected / `503` degraded) |
| **Auth** | `src/routes/authRoutes.js` | `GET /csrf`, `GET /username/check`, `POST /register`, `/signup/verify-otp`, `/signup/resend-otp`, `/login` (email/username/verified mobile), `/email/send-otp`, `/email/verify-otp`, `/mobile/send-otp`, `/mobile/verify-otp` (`403` when `MOBILE_LOGIN_ENABLED=false`), `/logout`, `GET /me`, `/password/forgot`, `/password/verify-otp`, `/password/reset`, `GET /oauth/google`, `POST /oauth/google/start`, `GET /oauth/google/callback` |
| **Users & Safety Book** | `src/routes/userRoutes.js` | `GET/PUT/PATCH /users/profile` (blocks direct unverified email swap; resets `phoneVerified` if `phone` changes); `POST /users/email/change-challenge`, `/email/change-request`, `/email/change-verify` (local password or Google 5m fresh-session + step-up OTP); `POST /users/phone/send-otp`, `/phone/verify-otp`; `/users/travellers*`, `/users/emergency-contacts*` |
| **Packages** | `src/routes/packageRoutes.js` | `GET /packages` (`?category=`), `GET /packages/:slug` (returns `estimatedPriceMinor` + `estimatedPriceInr`) |
| **Catalog (Ph 3)** | `src/routes/catalogRoutes.js` | `GET /destinations` (`?q=&page=&size=&sort=`), `GET /destinations/:slug`, `GET /destinations/:id/places` (`?category=`), `GET /places` (`?q=&category=&destinationId=`), `GET /places/:id` |
| **Trips & Budget (Ph 4–5)** | `src/routes/tripRoutes.js` | `GET/POST /trips`, `GET/PATCH/DELETE /trips/:id` (cascade delete + `409` optimistic locking + bounded `preferences`), `PATCH /trips/:id/preferences`, `GET/POST /trips/:id/days/:dayId/items`, `PATCH/DELETE .../items/:itemId`, `GET/POST /trips/:id/budget`, `PATCH/DELETE /trips/:id/budget/:itemId` (`computeTripBudgetSummary`) |
| **Bookings** | `src/routes/bookingRoutes.js` | `GET /`, `GET /:id` (`403` cross-user), `POST /` (`idempotencyKey`, `resolveOptionalPackageId`, server-derived `totalAmountMinor`, past `travelDate` `400`), `PATCH /:id/cancel` (`409` on confirmed/paid) |
| **Reviews** | `src/routes/reviewRoutes.js` | `GET /reviews` (public latest 50), `POST /reviews` (`requireAuth`, `resolveOptionalPackageId`) |
| **Contact** | `src/routes/contactRoutes.js` | `POST /contact` (`optionalAuth`), `GET /contact/my` (`requireAuth`) |
| **Notifications** | `src/routes/notificationRoutes.js` | `GET /notifications`, `PATCH /:id/read` (owner isolation) |
| **Payments** | `src/routes/paymentRoutes.js` | `GET /payments`, `POST /payments` (`503` gateway disabled) |
| **Safety (Ph 5)** | `src/routes/safetyRoutes.js` | `GET /safety/resources` (public; idempotently seeds 4 default India national emergency resources) |
| **Admin & Audit (Ph 5)** | `src/routes/adminRoutes.js` | `requireAuth + requireRole('ADMIN') + adminLimiter` (15m step-up `iat` on mutations, peer-admin protection, IP/UA `AuditLog`): `GET /admin/audit-logs`, `GET /admin/users`, `PATCH /admin/users/:id/status`, `GET /admin/contacts`, `PATCH /admin/contact/:id`, `GET /admin/providers`, `PATCH /admin/providers/:code` |
| **Providers (Ph 5)** | `src/routes/providerRoutes.js` | `GET /providers` (public registry, 7 `PLANNING_ONLY` seeded), `POST /providers/manual-starter` (`requireAuth`) |

---

## 3. Shared Security & Validation Patterns

- **Reuse OTP Helpers (`authRoutes.js`):** Always reuse `generateOtpRecord(now, expiryMs)`, `getCooldownRemainingSeconds()`, `verifyUserOtpField()`, and `createChannelOtpHandlers()`. Never log raw OTPs, passwords, SMTP credentials, or `MSG91_AUTH_KEY`; log masked targets via `maskEmail()` / `maskPhone()`.
- **Rate Limits (`src/middleware/rateLimiters.js`):** `authLimiter` (`25`/15m), `otpLimiter` (`10`/15m), `adminLimiter` (`60`/15m), `apiLimiter` (`200`/15m) — relaxed only when `NODE_ENV=test` at module load; uses `MemoryStore` for single-instance deployment (use `rate-limit-redis` before horizontal scaling).
- **CSRF & JWT (`src/middleware/csrf.js`, `src/middleware/auth.js`):** Cookie-authenticated mutations require `XSRF-TOKEN` + `X-XSRF-TOKEN` unconditionally; `setSessionCookie` & `setResetGrantCookie` emit `XSRF-TOKEN`; JWT sign & verify pin `HS256`.
- **Validation & Integrity (`src/utils/schemas.js`, `src/utils/normalize.js`, `src/utils/packageRef.js`, `src/utils/budgetCalc.js`):** All mutation bodies go through `validateBody(zodSchema)` (bounded `Trip.preferences`). Use `normalizeEmail`, `normalizeUsername`, `normalizePhone`, `classifyLoginIdentifier`, `isSafeIntegerMinor`, `resolveOptionalPackageId`, and `computeTripBudgetSummary`. Central `errorHandler.js` maps Mongoose `CastError` -> `400`.
- **Test Suites (`backend-node/tests/`):** `api.test.js`, `catalog.test.js`, `dashboard.test.js`, `db-hardening.test.js`, `email-login.test.js`, `frontend-security-runtime.test.js`, `mobile-otp.test.js`, `oauth.test.js`, `phase5.test.js`, `security.test.js`, `security-remediation.test.js`, `signup-otp.test.js`, `trip.test.js`, `unit.test.js`, `username-identifier-auth.test.js` (`126/126` passing across 15 suites).
