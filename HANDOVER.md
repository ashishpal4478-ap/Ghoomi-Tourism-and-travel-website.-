# GHOOMI Tourism & Travels — Project Handover Guide

**Target Branch:** `consolidation/node-mongodb-migration`  
**Active Stack:** Next.js `16.5.0` (React `19`, TypeScript) · Node.js + Express (`backend-node/`) · MongoDB + Mongoose (`ghoomi_db`)  
**Legacy Reference (Preserved, Do Not Break):** `backend/` (Java 21 / Spring Boot / MySQL reference for remaining Phase 3–5 migrations)

---

## 1. Project Architecture

- **`frontend/`**: Next.js App Router web application (`http://localhost:3000`). Communicates with `backend-node/` via `credentials: 'include'` (`HttpOnly` JWT session & reset-grant cookies + `X-XSRF-TOKEN` double-submit CSRF header).
- **`backend-node/`**: Primary Express REST API (`http://localhost:5000/api/v1`) backed by MongoDB (`ghoomi_db`). Handles authentication (local, username, email OTP, Google OAuth2, gated mobile SMS OTP), user profiles, curated packages, bookings, community reviews, contact inquiries, notifications, and payment gateway guard.
- **`backend/`**: Preserved legacy Java Spring Boot reference (`Destination`, `Place`, `Trip`, `ItineraryDay`, `ItineraryItem`, `SavedTraveller`, `EmergencyContact`).
- **`docs/` & `tracker.md`**: Consolidation audit documentation and milestone tracker.

---

## 2. Folder Structure

```text
Ghoomi-Tourism-and-travel-website.-/
├── backend-node/                  # Active Node.js + Express + MongoDB backend
│   ├── src/
│   │   ├── config/                # db.js (MongoDB + safe index sync), env.js
│   │   ├── middleware/            # auth.js, csrf.js, dbReady.js, errorHandler.js, rateLimiters.js, role.js, validate.js
│   │   ├── models/                # User, Booking, Package, Payment, Review, ContactMessage, Notification
│   │   ├── routes/                # authRoutes, userRoutes, packageRoutes, bookingRoutes, reviewRoutes, contactRoutes, notificationRoutes, paymentRoutes, healthRoutes
│   │   ├── services/              # oauthService.js
│   │   ├── scripts/               # seedPackages.js (insert-only starter package seeder)
│   │   ├── utils/                 # mailer.js, smsProvider.js (MSG91), normalize.js, schemas.js
│   │   ├── app.js
│   │   └── server.js
│   ├── tests/                     # 9 automated Node test suites (*.test.js)
│   └── .env.example
├── frontend/                      # Next.js 16.5.0 frontend
│   ├── public/                    # Landing video/poster/SVG assets + dashboard imagery
│   ├── src/
│   │   ├── app/                   # /, /login, /signup, /verify-otp, /forgot-password, /reset-password, /oauth/complete, /dashboard, /profile, /bookings, /reviews, /contact
│   │   ├── components/            # auth/ (Variation 3 UI + OTP modals + OAuth hook), dashboard/, landing/, ghoomi/
│   │   └── services/              # auth-api.ts, ghoomi-api.ts
│   └── .env.example
├── backend/                       # Legacy Java/MySQL backend (kept as migration reference)
├── docs/                          # Architecture, schema, migration & testing docs
├── tracker.md                     # Feature & milestone status board
└── HANDOVER.md                    # This handover guide
```

---

## 3. Installation & Environment Setup

### Prerequisites
- **Node.js** (tested on Node `24.x`) and `npm`
- **MongoDB** (local `mongod` on `127.0.0.1:27017` OR MongoDB Atlas URI targeting database `ghoomi_db`)

### Install Dependencies
```bash
npm --prefix backend-node install
npm --prefix frontend install
```

### Environment Variables (Never commit `.env` or `.env.local` — both are gitignored)

1. **Backend (`backend-node/.env`)** — copy from `backend-node/.env.example`:
   - `PORT=5000`
   - `NODE_ENV=development`
   - `MONGODB_URI=` (local `mongodb://127.0.0.1:27017/ghoomi_db` or MongoDB Atlas connection string)
   - `JWT_SECRET=` (required `>=32`-char non-placeholder random secret)
   - `JWT_EXPIRES_IN=7d`
   - `RESET_TOKEN_SECRET=` (required `>=32`-char secret **distinct** from `JWT_SECRET`)
   - `CORS_ALLOWED_ORIGINS=http://localhost:3000`
   - `COOKIE_SECURE=false` (`true` under HTTPS production)
   - **SMTP (Email OTP & Password Reset):** `SMTP_HOST`, `SMTP_PORT=587`, `SMTP_SECURE=false`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`
   - **Google OAuth2:** `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_OAUTH_REDIRECT_URI=http://localhost:5000/api/v1/auth/oauth/google/callback`, `OAUTH2_FRONTEND_REDIRECT_URI=http://localhost:3000/login`
   - **SMS / Mobile Login (MSG91):**
     ```env
     SMS_PROVIDER=msg91
     MSG91_AUTH_KEY=
     MSG91_TEMPLATE_ID=
     MSG91_SENDER_ID=GHOOMI
     MSG91_API_BASE_URL=https://control.msg91.com/api/v5/otp
     MOBILE_LOGIN_ENABLED=false
     ```
     > **Important:** Keep `MOBILE_LOGIN_ENABLED=false` until real `MSG91_AUTH_KEY` and `MSG91_TEMPLATE_ID` values are configured. `server.js` enforces `JWT_SECRET` and `RESET_TOKEN_SECRET` validation on boot.

2. **Frontend (`frontend/.env.local`)** — copy from `frontend/.env.example`:
   ```env
   NEXT_PUBLIC_AUTH_API_BASE_URL=http://localhost:5000/api/v1
   ```

---

## 4. MongoDB Setup, Package Seeding & Run Commands

1. **Start MongoDB** (ensure local MongoDB service is running or Atlas URI is configured in `backend-node/.env`).
2. **Seed Starter Packages (Insert-Only / Idempotent):**
   ```bash
   npm --prefix backend-node run seed:packages
   ```
   Seeds 3 `PLANNING_ONLY` starter packages (`kashmir-alpine-escape-5d`, `goa-coastal-retreat-4d`, `jaipur-heritage-stay-3d`) into `packages` if absent.
3. **Run Backend API (`:5000`):**
   ```bash
   npm --prefix backend-node run dev
   # or production start: npm --prefix backend-node start
   ```
4. **Run Frontend App (`:3000`):**
   ```bash
   npm --prefix frontend run dev
   # or production build + start:
   npm --prefix frontend run build
   npm --prefix frontend run start
   ```
5. **Verification Commands:**
   ```bash
   npm --prefix frontend run typecheck
   npm --prefix frontend run build
   npm --prefix backend-node test
   ```

---

## 5. API Endpoint Overview (`/api/v1`)

| Module | Endpoints | Auth / Guard |
|---|---|---|
| **Health** | `GET /health` | Public (`200` UP / `503` degraded) |
| **CSRF & Username** | `GET /auth/csrf`, `GET /auth/username/check` | Public, `authLimiter` |
| **Local Auth** | `POST /auth/register`, `/login`, `/logout`, `GET /auth/me` | `authLimiter` / `otpLimiter`, `requireAuth` for `/me` |
| **Signup Email OTP** | `POST /auth/signup/verify-otp`, `POST /auth/signup/resend-otp` | `otpLimiter`, 10m expiry, 60s cooldown, 5 attempts |
| **Password Recovery** | `POST /auth/password/forgot`, `/verify-otp`, `/reset` | `otpLimiter` / `authLimiter`, `ghoomi_reset_grant` `HttpOnly` cookie |
| **Passwordless Email** | `POST /auth/email/send-otp`, `POST /auth/email/verify-otp` | `otpLimiter`, 10m expiry, 60s cooldown, 5 attempts, SMTP rollback |
| **Mobile SMS OTP** | `POST /auth/mobile/send-otp`, `POST /auth/mobile/verify-otp` | `otpLimiter`, 5m expiry, 60s cooldown, 5 attempts, MSG91 (`503` if unconfigured) |
| **Google OAuth2** | `GET /auth/oauth/google`, `POST /auth/oauth/google/start`, `GET /auth/oauth/google/callback` | Timing-safe state cookie; supports redirect + popup `/oauth/complete` |
| **User Profile** | `GET/PUT/PATCH /users/profile` | `requireAuth`, resets `phoneVerified` if `phone` changes |
| **Packages** | `GET /packages` | Public (`?category=`) |
| **Bookings** | `GET /bookings`, `GET /bookings/:id`, `POST /bookings`, `PATCH /bookings/:id/cancel` | `requireAuth`, owner-scoped, idempotency key, past-date & confirmed-cancel guards |
| **Reviews** | `GET /reviews`, `POST /reviews` | Public `GET`; `requireAuth` for `POST` |
| **Contact** | `POST /contact` | `optionalAuth` |
| **Notifications** | `GET /notifications`, `PATCH /notifications/:id/read` | `requireAuth`, owner-scoped |
| **Payments** | `GET /payments`, `POST /payments` | `requireAuth`; `POST` returns `503` (gateway intentionally unconfigured) |

---

## 6. Authentication Flows & Security Controls

1. **Email / Username + Password Login:** `POST /auth/login` normalizes `identifier` (`classifyLoginIdentifier`), runs `bcrypt.compare` (including constant-time dummy hash check when absent), blocks `PENDING_EMAIL` accounts (`403 EMAIL_NOT_VERIFIED`), enforces active status, issues `HttpOnly` `ghoomi_session` JWT (`tv = user.tokenVersion`), and redirects frontend via `getPostLoginRoute(role)` (`USER` -> `/dashboard`, `ADMIN`/`PARTNER_APPLICANT` -> `/profile`).
2. **Signup Email OTP:** `POST /auth/register` creates inactive `PENDING_EMAIL` account (`role: USER` or `PARTNER_APPLICANT`), emails 6-digit hashed OTP (`10m`), rolls back exact pending record if SMTP fails, and activates on `/verify-otp?mode=signup`.
3. **Forgot Password OTP:** `/password/forgot` -> `/password/verify-otp` issues `HttpOnly` 10-min `ghoomi_reset_grant` -> `/password/reset` updates password and increments `tokenVersion` to revoke prior sessions.
4. **Passwordless Email Login Modal:** **Continue with Email** opens `EmailLoginModal` -> `POST /auth/email/send-otp` & `/verify-otp` -> confirms session via `authApi.me()` -> role-based redirect.
5. **Google OAuth2 (Popup + Redirect Fallback):** **Continue with Gmail** opens popup via `useGoogleAuth` (`mode: 'popup'`) -> `/oauth/google/callback` redirects to `/oauth/complete` (`postMessage` to opener -> `authApi.me()` -> role redirect); automatically falls back to full-page redirect (`?oauth=success|error`) when popups are blocked.
6. **Mobile SMS OTP & Verified Mobile Login:** `POST /auth/mobile/send-otp` & `/verify-otp` normalize Indian numbers to `+91...`, enforce `5m` expiry, `60s` cooldown, `5` attempts, and set `phoneVerified = true` + `phoneVerifiedAt`. Mobile password login (`MOBILE_LOGIN_ENABLED`) stays disabled (`403 MOBILE_LOGIN_DISABLED`) unless both `MOBILE_LOGIN_ENABLED=true` and MSG91 credentials are configured, and strictly rejects unverified numbers (`403 PHONE_NOT_VERIFIED`). Phone edits in `/users/profile` reset `phoneVerified = false`.
7. **CSRF & RBAC:** `csrfAndOriginGuard` enforces allowed `Origin`/`Referer`, `Sec-Fetch-Site`, and `XSRF-TOKEN`/`X-XSRF-TOKEN` double-submit validation on mutating requests; `requireRole(...roles)` guards privileged actions.

---

## 7. Known Limitations & Pending Migrations

- **Live SMS Delivery Unverified:** `MSG91_AUTH_KEY` and `MSG91_TEMPLATE_ID` are not configured in local `backend-node/.env`; `MOBILE_LOGIN_ENABLED` remains `false`. SMS suites run with a mocked test sender/fetch.
- **Live Browser E2E Not Yet Executed:** Frontend `typecheck` and `next build` pass (`14/14` routes), and `backend-node` API/DB tests pass against local MongoDB, while live browser walkthrough (`:3000` + live Gmail SMTP inbox + live Google Consent callback + live MSG91 SMS) still needs interactive testing with real credentials.
- **Unseeded Starter Packages Locally:** Local `ghoomi_db.packages` currently has `0` docs until `npm --prefix backend-node run seed:packages` is run.
- **Payment Gateway Guarded (`503`):** `POST /api/v1/payments` returns `503` intentionally until payment merchant integration is approved.
- **Pending Java -> Node Migrations (Phases 3–5 in `tracker.md`):** `Destination`/`Place` catalog (`IMP-04`), `Trip`/`ItineraryDay`/`ItineraryItem` wizard (`IMP-03`), `SavedTraveller`/`EmergencyContact`, `TripBudgetItem`, `SafetyResource`, and `ADMIN` endpoints remain in Java `backend/` pending migration to `backend-node/`.

## 8. Fresh Setup

Copy-Item backend-node/.env.example backend-node/.env
Copy-Item frontend/.env.example frontend/.env.local

## 9. Legacy Java Warning

SecurityConfig.java and AuthService.java contain uncommitted AuthenticationManager changes. Preserve them until independently verified with Java build and authentication tests.
