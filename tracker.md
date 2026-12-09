# GHOOMI — Project Tracker Index

**Active Branch:** `consolidation/node-mongodb-migration`

**Authoritative Stack:** Next.js `16.5.0` (React `19`, TypeScript) · Node.js + Express (`backend-node/`) · MongoDB (`ghoomi_db`)

**Preserved Reference:** Legacy Java 21 / Spring Boot / MySQL (`backend/`) kept read-only until Phases 3–5 migration completes.

**Honesty Rule:** Update statuses only with verified files, command outputs, and test evidence. Never mark blocked/unconfigured external integrations as live-ready.

---

## 1. Quick Status Snapshot (Verified 2026-12-09)

- **Frontend Checks:** `npm --prefix frontend run typecheck` **PASS (`exit 0`)** · `npm --prefix frontend run build` **PASS (`18` built routes + `Proxy (Middleware)`, `exit 0`)**
- **Backend Suite:** `npm --prefix backend-node test` **147/147 PASS** (`0` failed, `0` skipped across 18 suites including `e2e-user-journeys.test.js`, `production-readiness.test.js`, `architecture-layers.test.js`, `security-remediation.test.js` & live Next.js runtime `frontend-security-runtime.test.js`; SMTP, MSG91 SMS, Google OAuth HTTP mocked)
- **Dependency Audits (`--omit=dev`):** `backend-node` **0 vulnerabilities** (`mongoose@^9.13.3`, `nodemailer@^10.6.5`, `zod@^4.6.7`) · `frontend` **0 vulnerabilities**
- **Live MongoDB (`ghoomi_db`):** Accessible across **18 collections** (`users: 3`, `notifications: 14`, `providers: 7` `PLANNING_ONLY`, `safety_resources: 4`; redundant `user_1` removed, all indexes verified)
- **Active Flags / Blockers:** `MOBILE_LOGIN_ENABLED=false` (enforced across `/auth/login` + `/auth/mobile/*`); `POST /payments` returns `503`; live browser/OAuth/Atlas-console checks pending (`P2-05`, `SEC-017`)

> **Immediate Next Action:** Review uncommitted changes for Satyam commit (`HO-01`), clean up 6 gitignored `.bak` files manually (`SEC-016`), seed catalog (`HO-02`), run live `:3000`/`:5000` E2E (`P2-05`), verify MongoDB Atlas cloud controls (`SEC-017`), and build **Phase 6 (`FE-03`–`FE-05`)**.

---

## 2. Documentation Map

### Project & Architecture
- [Project Overview & Scope](docs/project/PROJECT_OVERVIEW.md) — Partitions 1–3, 55-entry route mapping, provider capability matrix, `CHK`/`REL` gates
- [System Architecture & ADRs](docs/project/ARCHITECTURE.md) — Stack evolution (MySQL -> MongoDB consolidation), auth/security design, existing `docs/` map
- [Handover Guide for Satyam](HANDOVER.md) — Quickstart install, env vars, run commands, endpoints, auth summary, and setup warnings
- [Specification Pack Index](README.md) · [Product Memory](memory.md) · [Enforceable Rules](rules.md)

### Tracking & Backlog
- [Current Status Snapshot](docs/tracking/CURRENT_STATUS.md) — Latest builds, tests, runtime readiness, and immediate priorities
- [Completed Tasks](docs/tracking/COMPLETED_TASKS.md) — Verified `P0`, `NODE`, `P1`, `P2`, `AUTH-01`–`AUTH-04`, `FE-01B`/`FE-02`, and Java `IMP-00`–`IMP-04`
- [Pending Tasks & Roadmap](docs/tracking/PENDING_TASKS.md) — Handover actions (`HO-01`–`02`), DB hardening (`DB-01`–`02`), Java->Node Phases 3–5, `FE-03`–`05`, `CLN-01`
- [Bugs, Issues & Blockers](docs/tracking/BUGS_AND_ISSUES.md) — Open `BLK-*` dependencies, DB/code consistency gaps, and historical resolved bugs
- [Changelog & Session Archive](docs/tracking/CHANGELOG.md) — Chronological history (`2026-11-03` to `2026-12-08`) + session log template
- [Tracker Refactor Report](docs/archive/TRACKER_REFACTOR_REPORT.md) — Refactoring summary, contradiction resolution, and preserved baseline audit

### Engineering Guides
- [Backend Guide (`backend-node/`)](docs/development/BACKEND_GUIDE.md) — Env keys, Express endpoints, shared OTP/SMS/OAuth helpers, test suites
- [Frontend Guide (`frontend/`)](docs/development/FRONTEND_GUIDE.md) — Next.js routes, Variation 3 glass login UI, OTP modals, popup/redirect OAuth
- [Database Guide (`ghoomi_db`)](docs/development/DATABASE_GUIDE.md) — Collections, live counts, partial/collation indexes, FK graph, index backlog
- [Development & Safety Rules](docs/development/DEVELOPMENT_RULES.md) — Protected legacy files, OTP/secret logging rules, provider truthfulness

---

## 3. Consolidated Milestone Board

| Track / Phase | Scope | Current Status | Detail Link |
|---|---|---|---|
| **Phase 0 & 1** (`P0`, `P1`) | Consolidation, secrets guard, `tokenVersion`, CSRF, Zod, OTP mailer, negative guards | **DONE** | [Completed](docs/tracking/COMPLETED_TASKS.md) |
| **Phase 2 & Auth** (`P2`, `AUTH-01`–`04`) | Email/username login, Signup OTP, Passwordless Email OTP, Google OAuth, MSG91 SMS OTP (gated) | **DONE** *(Code/Tests; Live SMS/OAuth E2E pending)* | [Completed](docs/tracking/COMPLETED_TASKS.md) / [Pending](docs/tracking/PENDING_TASKS.md) |
| **Core Satyam Node** (`NODE-01`–`10`) | Health, Profile, Packages (`/:slug`), Bookings (`cancel`), Reviews, Contact (`/my`), Notifications, Payment `503` | **VERIFIED** *(Full booking cancel, review & payment tests pass)* | [Completed](docs/tracking/COMPLETED_TASKS.md) |
| **DB & Index Hardening** (`DB-01`–`02`) | Runtime listeners, index alignment, central `CastError`, explicit `packageId` checks, integer minor paise | **VERIFIED** | [Completed](docs/tracking/COMPLETED_TASKS.md) / [Database](docs/development/DATABASE_GUIDE.md) |
| **Phase 3 (`IMP-04`)** (`P3-01`–`03`) | `Destination` & `Place` models, public catalog APIs, idempotent `seedDestinations`, 10 catalog tests | **VERIFIED** | [Completed](docs/tracking/COMPLETED_TASKS.md) |
| **Phase 4 (`IMP-03`)** (`P4-01`–`04`) | `Trip`, `ItineraryDay`, `ItineraryItem`, prefs, date rebuild, `409` lock, cascade delete, 9 trip tests | **VERIFIED** | [Completed](docs/tracking/COMPLETED_TASKS.md) |
| **Phase 5 (`IMP-08`, `IMP-11`)** (`P5-01`–`05`) | Travellers, Emergency Contacts, Budget engine, `/contact/my`, Safety, Admin/Audit, Providers (`PLANNING_ONLY`) | **VERIFIED (Backend)** *(Live AI/suppliers & FE UI pending)* | [Completed](docs/tracking/COMPLETED_TASKS.md) / [Pending](docs/tracking/PENDING_TASKS.md) |
| **Security Remediation** (`SEC-001`–`017` & Prod Hardening) | CSRF enforcement, Mobile OTP gate, Email-change OTP, Dep upgrades, CSP/Next headers, OAuth/JWT/Admin/Booking hardening, opt-in TOTP MFA + recovery codes, request IDs, PII log scrubbing, bounded queries, `/health/live` & `/health/ready`, graceful shutdown | **VERIFIED (App Code)** *(Live Redis cluster, Admin MFA UX & Atlas console checks remain external)* | [Completed](docs/tracking/COMPLETED_TASKS.md) / [Pending](docs/tracking/PENDING_TASKS.md) |
| **Phase 6 & 7** (`FE-01`–`05`, `CLN-01`) | Full Frontend-Backend Integration (`DONE`: Landing, Dashboard, Destinations/Places, Trips/Itinerary/Budget/Providers, Safety/Emergency Contacts, Profile MFA/Travellers/Verification, Admin Console, Contact History); Live interactive browser click-through & legacy cleanup (`PENDING`) | **IN PROGRESS (FE-03–05 Implemented)** | [Completed](docs/tracking/COMPLETED_TASKS.md) / [Pending](docs/tracking/PENDING_TASKS.md) |

---

## 4. Top Pending Actions & Open Blockers Summary

1. **Handover & Environment (`HO-01`, `HO-02`):** Commit consolidated working tree on Satyam's branch (excluding `.env` / `.env.local`) and run `npm --prefix backend-node run seed:packages` & `npm --prefix backend-node run seed:destinations`.
2. **Live E2E Verification (`P2-05`, `FE-01`, SMTP/SMS):** Run live browser checks on `:3000` / `:5000` for real Google Consent callback, Variation 3 card responsiveness, and live inbox OTPs; set `MSG91_AUTH_KEY` + `MSG91_TEMPLATE_ID` before enabling `MOBILE_LOGIN_ENABLED=true`.
3. **Frontend Integration (`FE-03`–`FE-05`):** Build Next.js pages for Destinations/Places, Trips & Budget planner, and Safety/Admin tools wired to the verified Phase 3–5 backend routes.
4. **Legacy Cleanup (`CLN-01`):** Retire/archive legacy `backend/` only after Satyam sign-off on live E2E + Java working-tree inspection.
5. **External Partner & Legal Gates (`BLK-002`–`007`):** Live supplier contracts, payment merchant gateway (`503` guard active), AI provider selection, and legal/privacy sign-off remain open.

---

## 5. Protected Files & Guardrails (Do Not Violate)

- **Do NOT modify or delete** the 3 pre-existing legacy Java working-tree files without explicit Java verification scope:
  `backend/BACKEND_FULL_AUDIT.txt`, `backend/src/main/java/com/ghoomi/common/config/SecurityConfig.java`, `backend/src/main/java/com/ghoomi/modules/auth/AuthService.java`.
- **Never** delete legacy `backend/`, expose `.env` secrets, enable `MOBILE_LOGIN_ENABLED=true` without MSG91 credentials, or fake booking/payment confirmations.

---

## 6. Legacy Consolidation Docs (Preserved)

Earlier audit & architecture snapshots in `docs/archive/consolidation-2026-12-05/`:
[PROJECT_OVERVIEW.md](docs/archive/consolidation-2026-12-05/PROJECT_OVERVIEW.md) · [SYSTEM_ARCHITECTURE.md](docs/archive/consolidation-2026-12-05/SYSTEM_ARCHITECTURE.md) · [FINAL_ARCHITECTURE.md](docs/archive/consolidation-2026-12-05/FINAL_ARCHITECTURE.md) · [MIGRATION_PLAN.md](docs/archive/consolidation-2026-12-05/MIGRATION_PLAN.md) · [CONSOLIDATION_TRACKER.md](docs/archive/consolidation-2026-12-05/CONSOLIDATION_TRACKER.md) · [API_DOCUMENTATION.md](docs/archive/consolidation-2026-12-05/API_DOCUMENTATION.md) · [DATABASE_SCHEMA.md](docs/archive/consolidation-2026-12-05/DATABASE_SCHEMA.md) · [FEATURE_AUDIT.md](docs/archive/consolidation-2026-12-05/FEATURE_AUDIT.md) · [COMBINED_AUDIT.md](docs/archive/consolidation-2026-12-05/COMBINED_AUDIT.md) · [TESTING_REPORT.md](docs/archive/consolidation-2026-12-05/TESTING_REPORT.md)
