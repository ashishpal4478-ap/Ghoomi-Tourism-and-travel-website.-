# GHOOMI — Pending Tasks & Remaining External Dependencies

Ordered by priority for handover, live verification, and frontend Phase 6 work.

---

## 1. Handover, Database Seeding & Live Verification (`NOT STARTED` / `BLOCKED`)

| ID | Task | Status | Notes / Blockers |
|---|---|---|---|
| **HO-01** | Commit Consolidated Working Tree | `NOT STARTED` | Review `git status`, keep or split pre-existing 3 `backend/` Java diffs, commit on Satyam's branch (exclude `.env` / `.env.local`) |
| **HO-02** | Seed Starter Data on Target DB | `NOT STARTED` | Run `npm --prefix backend-node run seed:packages` and `npm --prefix backend-node run seed:destinations` (`packages` currently `0` locally) |
| **`P2-05`** | Live Google OAuth Browser E2E | `NOT STARTED` | Test live Consent Screen -> callback -> popup `/oauth/complete` & redirect fallback in browser `:3000`/`:5000` |
| **`AUTH-01` / `AUTH-04` / `NODE-03` Live** | Live SMTP Inbox Verification | `NOT STARTED` | Run real inbox signup/login/reset OTP round-trip via `:3000` |
| **`AUTH-03` Live SMS** | Activate Live MSG91 SMS Delivery | `BLOCKED` | Blocked on real `MSG91_AUTH_KEY` + DLT `MSG91_TEMPLATE_ID`; keep `MOBILE_LOGIN_ENABLED=false` until configured |
| **`BLK-003`** | Payment Gateway Onboarding | `BLOCKED` | `POST /api/v1/payments` returns `503`; requires merchant account, webhook signing & settlement rules |
| **`BLK-002` / `BLK-004` / `BLK-006`** | Live Travel Suppliers, AI Vendor & Legal Review | `BLOCKED` | External suppliers (`Provider` registry stays `PLANNING_ONLY`), AI keys/policy, and legal/privacy compliance pending |

---

## 2. Phase 6 & 7 — Frontend Integration & Legacy Cleanup (`NOT STARTED`)

| ID | Task | Details | Dependencies |
|---|---|---|---|
| **`FE-01` Live** | Full Interactive UI Smoke Check | Click-through verify `/login` (Variation 3), `/signup`, `/dashboard`, `/profile`, `/bookings`, `/reviews`, `/contact` at `:3000` | Live backend + frontend dev servers |
| **`FE-03`** | Destinations & Places Frontend UI | Build `/destinations` & `/destinations/[slug]` pages calling new `GET /api/v1/destinations*` & `/places*` APIs + "Add to Itinerary Day" | `P3-02`, `P4-03` (`VERIFIED`) |
| **`FE-04`** | Trip Wizard, My Trips & Budget Hub UI | Build `/plan/new`, `/my-trips`, `/trips/[id]` wired to `/api/v1/trips*`, `/items`, `/budget`, and `/providers/manual-starter` | `P4-02`, `P5-02`, `P5-05` (`VERIFIED`) |
| **`FE-05`** | Travellers, Safety & Admin UI | Connect `/users/travellers*`, `/users/emergency-contacts*`, `/safety/resources`, and `/admin/*` into `/profile`, `/safety`, `/admin` | `P5-01`, `P5-04` (`VERIFIED`) |
| **`CLN-01` / `SEC-016`** | Post-Migration Legacy & Backup Cleanup | Manually remove the 6 gitignored backup files (`frontend/src/components/auth/{login-form,signup-form}.tsx.pre-email-*`, `frontend/src/services/auth-api.ts.pre-email-*`); archive/retire Java `backend/` only after Satyam sign-off | All `FE-*` verified |
| **`SEC-010` / `SEC-009` Cloud** | Shared Redis Rate Limit Store & Admin TOTP MFA | Single-instance `MemoryStore` & session-freshness step-up active in code; configure `rate-limit-redis` + TOTP MFA + reverse-proxy `TRUST_PROXY=1` before multi-instance / commercial launch | Production infrastructure |
| **`SEC-015` / `SEC-017` Manual** | Env Cleanup & MongoDB Atlas Cloud Verification | Deduplicate duplicate `SMTP_*` lines in local `backend-node/.env`; verify MongoDB Atlas TLS enforcement, least-privilege DB user RBAC, backup encryption, and IP allowlisting in Atlas Console | Manual cloud/local console check |
