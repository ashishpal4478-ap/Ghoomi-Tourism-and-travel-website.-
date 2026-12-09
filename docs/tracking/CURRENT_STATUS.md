# GHOOMI — Current Project Status

**Last Verified:** 2026-12-09  
**Branch:** `consolidation/node-mongodb-migration` (all changes uncommitted in working tree; zero commits/pushes made)

---

## 1. Latest Build & Automated Test Verification

| Check | Command | Result | Scope & Notes |
|---|---|---|---|
| **Frontend Typecheck** | `npm --prefix frontend run typecheck` | **PASS (`0` errors, exit `0`)** | Verified on Next.js `16.5.0` / TypeScript `5.7.3` |
| **Frontend Production Build** | `npm --prefix frontend run build` | **PASS (`14/14` static routes + `middleware.ts`, exit `0`)** | Security headers (`CSP`, `X-Frame-Options`, `HSTS`, `Referrer-Policy`, `Permissions-Policy`) + `/dashboard` & `/profile` middleware guard |
| **Node Backend Suite** | `npm --prefix backend-node test` | **126/126 PASS (`0` failed, `0` skipped)** | 15 suites (`api`, `catalog`, `dashboard`, `db-hardening`, `email-login`, `frontend-security-runtime`, `mobile-otp`, `oauth`, `phase5`, `security`, `security-remediation`, `signup-otp`, `trip`, `unit`, `username-identifier-auth`) against local MongoDB `ghoomi_db` + live `next start` runtime HTTP checks; SMTP, MSG91 SMS, Google OAuth HTTP mocked |
| **Prod Dependency Audit** | `npm --prefix backend-node audit --omit=dev` & `frontend audit --omit=dev` | **0 vulnerabilities (both)** | `mongoose@^9.13.3`, `nodemailer@^10.6.5`, `zod@^4.6.7` upgraded in `backend-node/` (`SEC-004`) |

---

## 2. Runtime, Environment & Database Readiness

- **MongoDB (`ghoomi_db`):** Accessible locally across **18 collections** (`users: 3`, `notifications: 14`, `providers: 7` `PLANNING_ONLY`, `safety_resources: 4` national defaults, `packages: 0`, `destinations: 0`, `places: 0`, `trips/itinerary_days/itinerary_items/saved_travellers/emergency_contacts/trip_budget_items/bookings/reviews/contact_messages/payments/audit_logs: 0`). Starter `packages` and `destinations` await `seed:packages` / `seed:destinations`. Redundant `notifications` `user_1` index removed; all Phase 3–5 query/text/unique indexes verified.
- **Frontend API Config:** `frontend/.env.local` targets `http://localhost:5000/api/v1` (gitignored).
- **Backend Secrets & Integrations (`backend-node/.env`):**
  - `JWT_SECRET`, `RESET_TOKEN_SECRET`, `SMTP_*`, and `GOOGLE_*` are configured locally (handshake verified earlier on `SMTP`; live Google Consent callback still pending interactive browser check `P2-05`).
  - `MSG91_AUTH_KEY` and `MSG91_TEMPLATE_ID` are **not configured**; `MOBILE_LOGIN_ENABLED` remains `false` (intentional safety lock).
- **Security Remediation Controls Active:** Mandatory double-submit CSRF on cookie-authenticated mutations + automatic frontend `ensureCsrfToken()` (`SEC-001`), `MOBILE_LOGIN_ENABLED=false` enforced across `/auth/login` + `/auth/mobile/*` with separated `/users/phone/*` verification (`SEC-002`), step-up password (local) and fresh reauth + existing-email OTP `/users/email/change-challenge` (Google-only) + anti-enumeration for primary email updates (`SEC-003`), uniform OTP cooldowns (`SEC-005`), bounded `Trip.preferences` validation (`SEC-007`), strict OIDC `email_verified === true` + `googleSub` consistency (`SEC-008`), Admin step-up freshness/peer protection/IP+UA in `GET /admin/audit-logs` + `adminLimiter` (`SEC-009`), configurable `TRUST_PROXY` (`SEC-010`), masked duplicate logs (`SEC-011`), `accounts.google.com` OAuth redirect lock + behavioral `auth-api.ts` cleanup (`SEC-012`), live Next.js HTTP header/redirect runtime suite (`SEC-006`), server-derived `Booking.totalAmountMinor` (`SEC-013`), and `HS256` JWT pinning (`SEC-014`).
- **Live Servers:** Ports `3000` and `5000` are stopped at rest; start via `npm --prefix backend-node run dev` and `npm --prefix frontend run dev`.
- **Git Hygiene:** Zero `.env` or secret files in tracked/untracked Git lists (`SECRET_FILE_HITS_IN_GIT=0`); legacy Java files (`backend/`) remain preserved.

---

## 3. Immediate Next Priorities

1. **Satyam Handover Review & Git Commit:** Review diffs cleanly (keep or separate the 3 pre-existing `backend/` Java modifications: `BACKEND_FULL_AUDIT.txt`, `SecurityConfig.java`, `AuthService.java`), commit on a dedicated branch, and seed catalog starters (`npm --prefix backend-node run seed:packages` & `seed:destinations`).
2. **Interactive E2E Verification (`:3000` + `:5000`):** Test real inbox Signup/Login/Reset OTPs, Google OAuth popup + fallback redirect (`P2-05`), Variation 3 UI across mobile/tablet/desktop, `/dashboard`, `/bookings`, `/profile`, `/reviews`, `/contact`.
3. **MSG91 Live Activation (When Ready):** Populate `MSG91_AUTH_KEY` + DLT `MSG91_TEMPLATE_ID` before setting `MOBILE_LOGIN_ENABLED=true`.
4. **Frontend Phase (`FE-03`–`FE-05`) & External Gates:** Build Destinations/Places explorer, Trip & Budget UI pages, and Safety/Admin UI pages against the completed Node Phase 3–5 APIs; wire payment gateway (`503` guard) & AI/supplier integrations when approved (`BLK-002`–`007`).
