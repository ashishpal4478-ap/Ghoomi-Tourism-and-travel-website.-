# GHOOMI — System Architecture & Technical Decisions

**Active Branch:** `consolidation/node-mongodb-migration`  
**Authoritative Runtime Stack:** Next.js `16.5.0` (`frontend/`) -> Express `4.21` (`backend-node/`, port `5000`) -> MongoDB `ghoomi_db`  
**Preserved Legacy Reference:** Spring Boot / Java 21 / MySQL 8.4 (`backend/`) — keep untouched until Phase 3–5 parity and `CLN-01` approval.

---

## 1. High-Level Architecture

```text
Browser (:3000 Next.js App Router)
  ├── Public Pages: /, /login, /signup, /verify-otp, /forgot-password, /reset-password, /oauth/complete, /reviews, /contact
  ├── Protected Pages: /dashboard (USER), /profile (USER / PARTNER_APPLICANT / ADMIN), /bookings
  └── credentials: 'include' + X-XSRF-TOKEN header + GET /auth/me session verification
          │
          ▼  (HTTP REST /api/v1)
Node.js + Express API (:5000 backend-node/)
  ├── Security Middleware: helmet, CORS allowlist, cookieParser, csrfAndOriginGuard, apiLimiter/authLimiter/otpLimiter, validateBody (Zod), requireAuth, requireRole
  ├── Auth Channels: Email/Username Password, Signup Email OTP, Password Reset OTP, Passwordless Email OTP Modal, MSG91 Mobile SMS OTP (gated), Google OAuth2 (Redirect + Popup)
  ├── Domain Routes: /users/profile, /packages, /bookings, /reviews, /contact, /notifications, /payments (503 guard), /health
  └── MongoDB (ghoomi_db via Mongoose) — autoIndex: false, safe duplicate check + syncAllIndexesSafely()
```

---

## 2. Historical Decision Evolution (Resolving Legacy Contradictions)

| Date | Decision | Status | Details |
|---|---|---|---|
| **2026-11-03** (`ADR-001` initial) | MySQL 8.4 + Java Spring Boot baseline | **Superseded for active runtime** (reference only) | Initially replaced PostgreSQL in specification docs; implemented on `integration/rehan-backend` (`IMP-00`–`IMP-04`). |
| **2026-12-05** (`Phase 0 Consolidation`) | **Next.js + Node.js/Express + MongoDB (`ghoomi_db`)** | **Approved & Active** | Consolidated Satyam's `origin/main` Node/MongoDB backend + frontend pages with Rehan's Java security invariants into `consolidation/node-mongodb-migration`. Java `backend/` retained strictly read-only until remaining modules migrate. |
| **2026-12-05** (`Next.js 16.5.0`) | Upgrade `next` `16.4.3` -> `16.5.0` | **Completed** | Isolated security upgrade (`npm audit`: `0` vulnerabilities) merged into `frontend/`. |
| **2026-12-07** (`Pathak Integration`) | Variation 3 Slanted Glass UI + Username/Identifier Auth | **Completed** | Separate `::before` pseudo-element creates the slanted glass card without skewing controls; username normalized lowercase with partial case-insensitive index; mobile password login disabled unless verified + SMS provider ready. |
| **2026-12-08** (`SMS & Handover`) | MSG91 SMS Provider + Email OTP Modal + Popup OAuth | **Completed (Code/Tests); SMS gated** | Added unified `createChannelOtpHandlers()`, MSG91 REST v5 abstraction, `email-login-modal.tsx` (`EmailLoginModal` + `MobileLoginModal`), and `use-google-auth.ts` popup flow with automatic redirect fallback. |

---

## 3. Authentication & Security Architecture

- **Cookie-Based Stateless JWT + Server Token Revocation (`auth.js`):**
  - `ghoomi_session` (`HttpOnly`, `SameSite=Lax`, `1d` or `7d` rememberMe) stores `{ sub, role, tv, type: 'session' }` signed with `JWT_SECRET`.
  - `User.tokenVersion` (`tv`) is checked on `requireAuth` / `optionalAuth` and incremented on `/logout` and `/password/reset`, immediately invalidating leaked/old tokens across devices.
  - `ghoomi_reset_grant` (`HttpOnly`, `10m`) uses a **distinct** `RESET_TOKEN_SECRET` (validated at server boot via `assertRequiredSecrets()`).
- **CSRF & Origin Defense (`csrf.js`):**
  - Blocks `Sec-Fetch-Site: cross-site`, enforces `CORS_ALLOWED_ORIGINS` on `Origin` / `Referer` for mutating requests, and validates double-submit `XSRF-TOKEN` cookie against `X-XSRF-TOKEN` header.
- **Role Enforcement & Account Separation:**
  - `POST /register` allows `traveller` (`USER`) or `partner_application` (`PARTNER_APPLICANT` — never `ADMIN`).
  - Google OAuth strictly assigns `USER` on new creation, links existing matching verified emails without overwriting `passwordHash`, and rejects deactivated accounts (`isActive: false` with `verificationStatus !== 'PENDING_EMAIL'`).
- **Channel OTP Parity & Anti-Enumeration (`authRoutes.js`):**
  - Cryptographically random 6-digit codes (`crypto.randomInt`), stored only as BCrypt(10) hashes (`select: false`), `10m` email expiry / `5m` mobile expiry, `60s` cooldown, max `5` failed attempts (`429`), rollback on delivery error, and generic `200` responses for unknown/ineligible targets on `send-otp` / `forgot`.

---

## 4. Existing Legacy Reference Docs (`docs/archive/consolidation-2026-12-05/`)

Earlier consolidation documents remain available in `docs/archive/consolidation-2026-12-05/`:
- [API_DOCUMENTATION.md](../archive/consolidation-2026-12-05/API_DOCUMENTATION.md) · [DATABASE_SCHEMA.md](../archive/consolidation-2026-12-05/DATABASE_SCHEMA.md) · [MIGRATION_PLAN.md](../archive/consolidation-2026-12-05/MIGRATION_PLAN.md) · [SYSTEM_ARCHITECTURE.md](../archive/consolidation-2026-12-05/SYSTEM_ARCHITECTURE.md) · [FINAL_ARCHITECTURE.md](../archive/consolidation-2026-12-05/FINAL_ARCHITECTURE.md) · [COMBINED_AUDIT.md](../archive/consolidation-2026-12-05/COMBINED_AUDIT.md) · [FEATURE_AUDIT.md](../archive/consolidation-2026-12-05/FEATURE_AUDIT.md) · [CONSOLIDATION_TRACKER.md](../archive/consolidation-2026-12-05/CONSOLIDATION_TRACKER.md) · [TESTING_REPORT.md](../archive/consolidation-2026-12-05/TESTING_REPORT.md).
