# GHOOMI — Repository-Wide Instructions for Coding Agents

> **Active Branch:** `consolidation/node-mongodb-migration`  
> **Authoritative Runtime Stack:** Next.js `16.5.0` (`frontend/`, port `3000`) · Node.js + Express (`backend-node/`, port `5000`) · MongoDB (`ghoomi_db`)  
> **Legacy Reference:** Java 21 / Spring Boot (`backend/`) and historical MySQL DDL (`database/`) are preserved read-only for reference.

Read [tracker.md](tracker.md), [HANDOVER.md](HANDOVER.md), [docs/project/ARCHITECTURE.md](docs/project/ARCHITECTURE.md), and [docs/development/DEVELOPMENT_RULES.md](docs/development/DEVELOPMENT_RULES.md) before making architectural or feature changes. Historical Partition 1 specs (`prd.md`, `trd.md`, `App Flow.md`, `Backend Schema.md`, `Implementation plan.md`, `UI-UX design Brief.md`) remain archived under `docs/archive/specs/` *(note: earlier `MySQL` references in `rules.md`/`memory.md` predate the `2026-12-05` Node.js + MongoDB consolidation)*.

---

## Mandatory Execution & Safety Contract

1. **Inspect before modifying.** Check existing routes, Mongoose models, Zod schemas, Next.js components, and test assertions first; never overwrite working code or duplicate existing modules.
2. **Enforce strict security & authorization.** Protect private routes with cookie JWT (`requireAuth`) and `requireRole(...)`, enforce DB-query owner isolation, keep CSRF (`csrfAndOriginGuard`) and rate limiters intact, and store monetary fields in integer minor paise.
3. **Truthfulness & gated integrations.** Never fabricate live supplier fares/bookings/payments, keep `MOBILE_LOGIN_ENABLED=false` unless real MSG91 credentials are configured, keep `POST /api/v1/payments` returning `503`, and keep AI/booking adapters `PLANNING_ONLY`.
4. **Never leak secrets or edit protected legacy files.** Never print or commit `.env`, `.env.local`, API keys, tokens, OTPs, or raw PII, and never modify:
   - `backend/BACKEND_FULL_AUDIT.txt`
   - `backend/src/main/java/com/ghoomi/common/config/SecurityConfig.java`
   - `backend/src/main/java/com/ghoomi/modules/auth/AuthService.java`
5. **Verify before reporting.** Run and report actual results from:
   - `npm --prefix frontend run typecheck`
   - `npm --prefix frontend run build`
   - `npm --prefix backend-node test`
6. **Keep docs synchronized.** Update `tracker.md`, `HANDOVER.md`, and `docs/tracking/*` only with verified evidence and exact test counts.
