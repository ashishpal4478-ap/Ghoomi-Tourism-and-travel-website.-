# GHOOMI — System Architecture (Target Consolidated Node.js + MongoDB Architecture)

**Audit Date:** 2026-12-05  
**Target Stack:** Next.js 16 (React 19, TypeScript, Tailwind CSS v4) → Node.js + Express.js REST API → MongoDB (Mongoose ODM)

---

## 1. Current vs. Target Architecture

### 1.1 Current State (Split Across Two Branches)

```text
[Branch: integration/rehan-backend]
  Next.js Frontend (Auth pages only, :3000)
     |-- HTTP Session Cookie (JSESSIONID) + XSRF-TOKEN CSRF
     v
  Java 21 / Spring Boot 3.4.3 (:8080)
     |-- Auth + OAuth2 Google + JavaMailSender HTML OTP
     |-- Destination + Place Catalog
     |-- Trip + ItineraryDay + ItineraryItem (Optimistic Locking)
     v
  MySQL 8.4 (ghoomi_dev, Flyway V1 + V2)

[Branch: origin/main @ c32f8da]
  Next.js Frontend (Auth + /bookings + /reviews + /contact + /profile, :3000)
     |-- HTTP-only JWT Cookie (ghoomi_session, ghoomi_reset_grant)
     v
  Node.js / Express 4.21 (:5000)
     |-- Health, Auth/OTP, User Profile, Packages, Bookings, Payments (503 stub),
         Reviews, Contact Messages, Notifications
     v
  MongoDB Atlas (ghoomi_db via Mongoose 8.12)
```

### 1.2 Target Consolidated Architecture

```mermaid
flowchart LR
  Client[Browser / Next.js 16 App Router :3000]
  Client -->|HTTPS/HTTP + credentials:include + JSON /api/v1| Express[Node.js + Express API :5000]

  subgraph Middleware
    Security[Helmet + Strict CORS + CookieParser + RateLimiters]
    AuthMW[requireAuth / optionalAuth / requireRole + Origin/CSRF Guard]
    DBGate[requireDatabase Check]
    Err[Centralized ErrorHandler]
  end

  Express --> Security --> AuthMW --> DBGate

  subgraph Modules
    M_Auth[Auth & OAuth2 Google + OTP Recovery]
    M_User[Profile, Preferences, SavedTravellers, EmergencyContacts]
    M_Catalog[Destinations & Places - Attractions/Food/Activities + Packages]
    M_Trip[Trips, Versioning, ItineraryDays & ItineraryItems]
    M_Budget[Deterministic Budget Engine - minor INR paise]
    M_Booking[Bookings, Capability Modes & Payment Status Guard]
    M_Community[Reviews, Contact/Support, Notifications]
    M_Admin[Admin & Partner Operations + Audit Logs]
  end

  AuthMW --> Modules
  Modules --> Err

  Modules --> Mongo[(MongoDB - ghoomi_db via Mongoose)]
  M_Auth -->|Nodemailer SMTP| Mail[Outbound Email Service]
  M_Auth -->|OAuth 2.0 Code Flow| Google[Google OAuth2]
```

---

## 2. Backend Layering & Responsibility Analysis

In the inspected `backend-node/` (`c32f8da`), routes currently embed validation, database queries, and business logic directly inside `src/routes/*.js`. As Java modules (Trips, Itinerary, Catalog, Budget, OAuth2) are migrated, `backend-node` should adopt a clean **Controller/Route → Service → Model** separation:

1. **Config (`src/config/`):**
   - `env.js`: Loads `.env`, parses comma-separated CORS origins, configures JWT/reset secrets, SMTP config, Google OAuth2 client credentials, and normalizes `MONGODB_URI`.
   - `db.js`: Manages Mongoose connection (`autoIndex: false`), runs `inspectUserDuplicates()` prior to syncing unique indexes, and exposes `getDatabaseStatus()`.
2. **Middleware (`src/middleware/`):**
   - `auth.js`: Extracts `ghoomi_session` HTTP-only cookie (or `Authorization: Bearer`) JWT, verifies `type === 'session'` and `user.isActive`, and attaches `req.user`.
   - `role.js` *(Missing — needed)*: Enforces RBAC (`ADMIN`, `PARTNER_APPLICANT`, `USER`) on privileged routes.
   - `csrf.js` / `originCheck.js` *(Missing — needed)*: Protects cookie-authenticated mutating endpoints against CSRF.
   - `dbReady.js`: Fails fast with `503` when MongoDB `readyState !== 1`.
   - `rateLimiters.js`: `apiLimiter` (200/15m), `authLimiter` (25/15m), `otpLimiter` (10/15m). *(Note: test mode currently multiplies limits by 20–50x.)*
   - `errorHandler.js`: Maps Mongoose `ValidationError` (400), duplicate key `11000` (409), invalid JSON (400), CORS errors (403), and unexpected errors (500) without leaking stack traces.
3. **Services (`src/services/` — recommended addition):**
   - Extract reusable business rules (e.g., `tripService` date validation, day scaffolding, version checks; `otpService` cooldown, attempt limits, BCrypt hash verification; `oauthService` Google state/code exchange & account linking; `emailService` rich HTML + plain-text MIME templates).
4. **Models (`src/models/`):**
   - Mongoose schemas enforcing types, enums, string length bounds, and explicit indexes (`unique` & compound query indexes).
5. **Routes (`src/routes/`):**
   - Thin Express routers handling request parsing/Zod validation and calling services.

---

## 3. Security & Session Architecture Comparison

| Concern | Java Backend (`integration/rehan-backend`) | Node Backend (`c32f8da`) | Target Consolidated Design |
|---|---|---|---|
| **Session Mechanism** | Server-side `HttpSession` (`JSESSIONID`), invalidates on logout, max 5 concurrent sessions | Stateless JWT in `HttpOnly` cookie (`ghoomi_session`, 1d or 7d `rememberMe`) | Keep `HttpOnly` JWT cookie (`ghoomi_session`) + add `tokenVersion` on `User` checked in `requireAuth` so logout and password reset revoke old tokens across sessions |
| **CSRF Protection** | `CookieCsrfTokenRepository` (`XSRF-TOKEN` cookie + `X-XSRF-TOKEN` header) | None (`sameSite: 'lax'` cookie only; `CORS` checks `Origin` header if sent) | Enforce explicit `Origin`/`Referer` check or double-submit CSRF token on mutating cookie-auth routes (`POST`/`PUT`/`PATCH`/`DELETE`) |
| **Password Hashing** | `BCryptPasswordEncoder(12)` | `bcryptjs` cost `12` | Keep `bcryptjs` cost `12` (compatible with existing hashes) |
| **OTP Storage & Hashing** | Separate `otp_records` table, BCrypt hash, 10-min expiry, 60s cooldown, max 5 attempts, deleted after reset | Embedded `user.passwordResetOtp` subdocument, BCrypt hash (cost 10), 10-min expiry, 60s cooldown, max 5 attempts, cleared on reset | Either keep separate `OtpRecord` collection with TTL index (supports multiple OTP purposes cleanly) or harden embedded field + add session revocation on reset |
| **Password Reset Grant** | Server `HttpSession` attributes (`PASSWORD_RESET_AUTHORIZED_EMAIL`, 15-min TTL) | `HttpOnly` JWT cookie `ghoomi_reset_grant` (10-min TTL, separate `RESET_TOKEN_SECRET`) | Keep `ghoomi_reset_grant` signed with mandatory dedicated `RESET_TOKEN_SECRET` (do not fall back silently if missing in production) + bind `tokenVersion` |
| **OAuth2 (Google)** | Spring Security `oauth2Login` (`/oauth2/authorization/google`, `/login/oauth2/code/google`), `CustomOAuth2UserService` | `POST /api/v1/auth/oauth/google/start` stub returning `503` unless external URL env var is set | Implement native Express OAuth2 authorization code + PKCE/state cookie flow (`/api/v1/auth/oauth/google/start` + `/api/v1/auth/oauth/google/callback`) supporting both `link` and `create` with `role: 'USER'` |
| **API Envelope** | `{ success, message, data, timestamp }` | `{ success, message, user / bookings / packages / reviews / notifications }` | Standardize Node response shape cleanly (or provide consistent top-level keys aligned with `ghoomi-api.ts` and `auth-api.ts` without breaking existing UI) |
| **Ports** | Backend `:8080`, Frontend `:3000` | Backend `:5000`, Frontend `:3000` | Backend `:5000`, Frontend `:3000` (configure `NEXT_PUBLIC_AUTH_API_BASE_URL=http://localhost:5000/api/v1`) |
