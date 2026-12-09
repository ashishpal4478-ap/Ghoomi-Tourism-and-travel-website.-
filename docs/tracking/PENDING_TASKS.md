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
| **`FE-01` Live** | Full Interactive UI Smoke Check | Visual click-through verify `/login` (Variation 3), `/signup`, `/dashboard`, `/destinations`, `/trips`, `/safety`, `/profile`, `/bookings`, `/reviews`, `/contact`, `/admin` in live desktop/mobile browser | Live backend + frontend dev servers |
| **`FE-03`–`FE-05` Built** | Frontend Phase 6 Routes Implemented | Built & verified at HTTP + TypeScript + `next build` level (`destinations`, `destinations/[slug]`, `trips`, `trips/[id]`, `safety`, `profile` MFA/Travellers, `admin`) — only live browser visual QA & seed target prod DB remain | Live DB & visual QA |
| **`CLN-01` / `SEC-016`** | Post-Migration Legacy & Backup Cleanup | Manually archive/retire legacy `backend/` only after Satyam sign-off; remove old gitignored `.bak` backups manually if still present | All live E2E verified |
| **`SEC-010` / `SEC-009` Cloud** | Provision Live Redis Store & Atlas Replica Set | Pluggable `storeFactory` & backend/frontend TOTP `/auth/mfa/*` UI are verified in code; attach live `rate-limit-redis` (`REDIS_URL`), provision Atlas replica set for ACID multi-doc transactions, and set `TRUST_PROXY=1` behind production reverse proxy | Production infrastructure |
| **`SEC-015` / `SEC-017` Manual** | Env Cleanup & MongoDB Atlas Cloud Verification | Deduplicate duplicate `SMTP_*` lines in local `backend-node/.env`; verify MongoDB Atlas TLS enforcement, least-privilege DB user RBAC, backup encryption, and IP allowlisting in Atlas Console | Manual cloud/local console check |
