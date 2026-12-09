# GHOOMI — Node.js + Express + MongoDB Backend (`backend-node/`)

Centralized Node.js + Express + Mongoose REST API for GHOOMI Tourism & Travels (`http://localhost:5000/api/v1`), backed by MongoDB (`ghoomi_db`).

The legacy Java Spring Boot + MySQL implementation remains preserved as a read-only reference in `../backend/` (snapshots archived in `../archive/snapshots/`).

## 1. Environment Setup

1. Copy `.env.example` to `backend-node/.env` (never commit `.env`).
2. Configure required core variables:
   ```env
   PORT=5000
   NODE_ENV=development
   MONGODB_URI=mongodb+srv://YOUR_DB_USER:YOUR_PASSWORD@YOUR_CLUSTER.mongodb.net/ghoomi_db?retryWrites=true&w=majority
   JWT_SECRET=<at-least-32-char-random-secret>
   RESET_TOKEN_SECRET=<distinct-at-least-32-char-random-secret>
   CORS_ALLOWED_ORIGINS=http://localhost:3000
   COOKIE_SECURE=false
   TRUST_PROXY=false
   ```
   *(For local MongoDB development, use `mongodb://127.0.0.1:27017/ghoomi_db`.)*
3. Configure **SMTP** (`SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`) for signup, login, email-change, and password recovery OTP emails.
4. Configure **Google OAuth 2.0** (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_OAUTH_REDIRECT_URI=http://localhost:5000/api/v1/auth/oauth/google/callback`, `OAUTH2_FRONTEND_REDIRECT_URI=http://localhost:3000/login`).
5. **SMS OTP (MSG91):** Keep `MOBILE_LOGIN_ENABLED=false` unless valid `MSG91_AUTH_KEY` and `MSG91_TEMPLATE_ID` values are set.

## 2. Run, Seed & Test Commands

```powershell
# Install dependencies
npm --prefix backend-node install

# Optional: idempotent starter seeds (safe to re-run)
npm --prefix backend-node run seed:packages
npm --prefix backend-node run seed:destinations

# Run full automated test suite (16 suites)
npm --prefix backend-node test

# Start development server with watch mode (http://localhost:5000)
npm --prefix backend-node run dev
```

## 3. Architecture & Modules (`src/`)

- `config/` — `env.js` (strict secret/origin validation), `db.js` (connection listeners, duplicate checks, `syncAllIndexesSafely()`)
- `middleware/` — `auth.js`, `csrf.js`, `dbReady.js`, `errorHandler.js`, `rateLimiters.js`, `role.js`, `validate.js`
- `models/` — `User`, `Booking`, `Package`, `Payment`, `Review`, `ContactMessage`, `Notification`, `Destination`, `Place`, `Trip`, `ItineraryDay`, `ItineraryItem`, `SavedTraveller`, `EmergencyContact`, `TripBudgetItem`, `SafetyResource`, `AuditLog`, `Provider`
- `validators/` — Domain Zod validation modules (`common`, `authValidators`, `userValidators`, `bookingValidators`, `tripValidators`, `adminValidators`, `index.js`)
- `controllers/` — Request/response controllers (`auth`, `user`, `trip`, `booking`, `catalog`, `provider`, `admin`, `safety`, `package`, `review`, `contact`, `notification`, `payment`, `health`)
- `services/` — `oauthService.js`, `otpService.js`, `tripService.js`
- `routes/` — Thin declarative Express routers wiring middleware + validators to controllers
- `utils/` — `apiResponse.js`, `budgetCalc.js`, `mailer.js`, `normalize.js`, `packageRef.js`, `queryHelpers.js`, `schemas.js` (compat barrel), `smsProvider.js`
