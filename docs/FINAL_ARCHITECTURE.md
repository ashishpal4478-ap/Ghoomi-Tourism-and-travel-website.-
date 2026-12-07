# GHOOMI — Final Approved System Architecture (`FINAL_ARCHITECTURE.md`)

**Status:** Approved Architecture Specification (Preparation Phase — No Application Code Implemented Yet)  
**Date:** 2026-12-05  
**Final Stack:**
- **Frontend:** Next.js 16 (App Router) + React 19 + TypeScript + Tailwind CSS v4
- **Active Backend:** Node.js + Express.js (`backend-node/` — **kept at `backend-node/` until migration & full verification complete**)
- **Database:** MongoDB (`ghoomi_db`) via Mongoose 8.12 ODM
- **Temporary Reference Only:** `backend/` (Java 21 + Spring Boot 3.4.3 + MySQL 8.4) — preserved intact until all migrated Node.js features pass verification

---

## 1. High-Level Topology

```mermaid
flowchart TB
  Browser[Next.js 16 + React 19 Client :3000]
  Browser -->|HTTPS/HTTP + credentials:include + JSON /api/v1| Express[Node.js + Express API - backend-node/ :5000]

  subgraph Edge_Middleware["Security & Request Pipeline"]
    M1[Helmet Security Headers]
    M2[Strict CORS Allowlist]
    M3[Cookie Parser + JSON 256kb Limit]
    M4[Rate Limiters: api / auth / otp]
    M5[Origin / CSRF Guard for Cookie Mutations]
    M6[requireAuth / optionalAuth + tokenVersion Check]
    M7[requireRole RBAC Guard]
    M8[requireDatabase 503 Gate]
  end

  Express --> Edge_Middleware

  subgraph Domain_Modules["Consolidated Node.js Backend Modules (backend-node/src/)"]
    Auth[Auth + OTP Recovery + Google OAuth2]
    User[Users, Preferences, SavedTravellers, EmergencyContacts]
    Catalog[Destinations, Places - Food/Attractions/Activities, Packages]
    Trip[Trips, Optimistic Locking, ItineraryDays, ItineraryItems]
    Budget[Deterministic Budget Engine - Integer Paise]
    Booking[Bookings, Idempotency & Capability Modes]
    Payment[Payments Guard - 503 until Approved Gateway]
    Ops[Reviews, Contact/Support, Notifications, Safety, Admin/Audit]
  end

  Edge_Middleware --> Domain_Modules
  Domain_Modules --> ErrorHandler[Centralized Safe ErrorHandler]
  Domain_Modules --> Mongo[(MongoDB - ghoomi_db)]
  Auth -->|Nodemailer SMTP| SMTP[Outbound Email Provider]
  Auth -->|OAuth 2.0 Auth Code Flow| Google[Google Identity]

  JavaRef[backend/ Java + MySQL - TEMPORARY READ-ONLY REFERENCE] -.->|Behavioral & Test Reference Only| Domain_Modules
```

---

## 2. Preserved Repository Folder Architecture (During Migration)

| Directory / File | Role in Approved Architecture | Lifecycle Rule |
|---|---|---|
| `frontend/` | Active Next.js 16 application (preserving Satyam's `/bookings`, `/reviews`, `/contact`, `/profile`, `GhoomiAppShell`, `ToastProvider` + Rehan's auth UI & `?oauth=` callback handling) | Active & extended in Phases 0 & 6 |
| `backend-node/` | Active Node.js + Express + Mongoose API on port `5000` | **Do NOT rename to `backend/` yet** until cutover verification completes |
| `backend/` | Rehan's Spring Boot + MySQL implementation (including uncommitted `SecurityConfig`/`AuthService` fixes) | **Temporary reference only** — do not delete or modify |
| `backups/`, `ghoomi-backup-*`, `*.bak`, `*.pre-email-*` | Historical snapshots | **Do NOT delete yet** — clean up only after Phase 7 verification & explicit approval |
| `docs/` | Consolidated architecture, audit, schema, API, migration, and test docs | Living engineering specification |

---

## 3. Target Internal Structure of `backend-node/`

As Java features are migrated cleanly into `backend-node/`, the backend follows a modular **Routes → Middleware/Validation → Services → Models** pattern:

```text
backend-node/
├── .env.example
├── package.json
├── src/
│   ├── server.js               # Startup secret validation + Mongo connect + HTTP listen (:5000)
│   ├── app.js                  # Express app, Helmet, CORS, cookies, limiters, /api/v1 routers, errorHandler
│   ├── config/
│   │   ├── env.js              # Env loader + Mongo URI normalization + OAuth/SMTP/CORS config
│   │   └── db.js               # Mongoose connect + duplicate inspection + safe syncIndexes
│   ├── middleware/
│   │   ├── auth.js             # HttpOnly JWT session/reset cookies, requireAuth (+ tokenVersion), optionalAuth
│   │   ├── role.js             # [Target] requireRole('ADMIN', 'SUPPORT', ...)
│   │   ├── csrf.js             # [Target] Origin/Referer or CSRF token validation on mutating requests
│   │   ├── dbReady.js          # 503 fast-fail when Mongoose disconnected
│   │   ├── rateLimiters.js     # authLimiter, otpLimiter, apiLimiter
│   │   ├── validate.js         # [Target] Zod schema validator middleware
│   │   └── errorHandler.js     # Safe 400/401/403/404/409/500 normalization
│   ├── models/                 # User, Trip, ItineraryDay, ItineraryItem, Destination, Place,
│   │                           # Package, Booking, Payment, Review, ContactMessage, Notification,
│   │                           # SavedTraveller, EmergencyContact, SafetyResource, AuditLog
│   ├── services/               # [Target] authService, oauthService, emailService, tripService,
│   │                           # catalogService, budgetService
│   ├── routes/                 # health, auth, user, destination, place, trip, package,
│   │                           # booking, payment, review, contact, notification, safety, admin
│   ├── utils/
│   │   ├── mailer.js           # Nodemailer transporter + Java-ported responsive HTML/text OTP templates
│   │   └── normalize.js        # Email, E.164 phone, password strength, text sanitization
│   └── scripts/
│       ├── seedPackages.js     # Existing idempotent package seeder
│       └── seedDestinations.js # [Target] Non-destructive curated destination/place seeder
└── tests/
    ├── unit.test.js
    ├── api.test.js
    ├── oauth.test.js           # [Target] Ported from CustomOAuth2UserServiceTest
    ├── catalog.test.js         # [Target] Ported from DestinationControllerTest
    └── trip.test.js            # [Target] Ported from TripControllerTest
```

---

## 4. Security & Data Invariants (Approved Baseline)

1. **Session & Token Revocation:** `ghoomi_session` (`HttpOnly`, `SameSite=Lax`, `Secure` in prod) carries `{ sub, role, tv: tokenVersion, type: 'session' }`. Updating password or revoking sessions increments `User.tokenVersion`, invalidating previously issued tokens.
2. **Least Privilege & Anti-Elevation:** Registration (`traveller` or `partner_application`) and Google OAuth2 can never assign `ADMIN` or `SUPPORT` roles.
3. **Strict Tenant Isolation:** Trips, itinerary days/items, saved travellers, emergency contacts, notifications, and bookings are strictly scoped to `req.user._id`. Private trip lookups return `404` on non-owned IDs to prevent IDOR enumeration; existing `GET /bookings/:id` preserves `403` compatibility with existing Node tests unless intentionally unified.
4. **Integer Minor Units for Money:** All migrated & new prices/budgets (`targetBudgetMinor`, `estimateMinor`, `estimatedCostMinor`, `amountPaise`) use integer paise (`INR`) rather than floating-point numbers.
5. **Truthful Capability Labeling:** `PLANNING_ONLY`, `REDIRECT`, `LIVE_SEARCH_EXTERNAL_CHECKOUT`, and `DIRECT_BOOKING` remain explicit. Payment execution stays `503` until an approved payment gateway and verified webhook flow are configured.
