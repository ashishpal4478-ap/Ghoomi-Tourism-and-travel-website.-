# GHOOMI Tourism & Travels

Full-stack travel planning and booking platform on branch `consolidation/node-mongodb-migration`.

## Active Technology Stack

- **Frontend (`frontend/`):** Next.js `16.5.0` (App Router), React `19`, TypeScript (`http://localhost:3000`)
- **Backend (`backend-node/`):** Node.js, Express `4.21`, Mongoose `9.13` (`http://localhost:5000/api/v1`)
- **Database:** MongoDB (`ghoomi_db`)
- **Legacy Reference (`backend/` & `database/`):** Java 21 / Spring Boot 3 backend (`backend/`) and historical MySQL DDL (`database/`) preserved as read-only migration reference

---

## Repository Structure

```text
Ghoomi-Tourism-and-travel-website.-/
├── frontend/                  # Active Next.js 16.5 + React 19 + TypeScript application
├── backend-node/              # Active Node.js + Express + MongoDB REST API & test suites
├── backend/                   # Legacy Java Spring Boot backend (reference only)
├── database/                  # Historical MySQL reference SQL & master specification PDF
├── docs/                      # Architecture, tracking, engineering guides, and docs/archive/
├── archive/                   # Archived frontend backups, snapshots, and historical audit dumps
├── HANDOVER.md                # Environment, setup, API, and tester handover guide
└── tracker.md                 # Central project tracker and documentation index
```
*(Original Partition 1 specs — `prd.md`, `trd.md`, `App Flow.md`, `Backend Schema.md`, `Implementation plan.md`, `UI-UX design Brief.md` — are preserved under `docs/archive/specs/`.)*

---

## Quick Start (Development)

### 1. Prerequisites
- Node.js (tested on Node `24.x`) and `npm`
- MongoDB running locally (`127.0.0.1:27017`) or a configured MongoDB Atlas URI for `ghoomi_db`

### 2. Install Dependencies
```bash
npm --prefix backend-node install
npm --prefix frontend install
```

### 3. Configure Environment Files
- Copy `backend-node/.env.example` to `backend-node/.env` and set `MONGODB_URI`, `JWT_SECRET`, and `RESET_TOKEN_SECRET` (distinct `>=32`-character secrets). Configure `SMTP_*` and `GOOGLE_*` variables when testing live email OTP or Google OAuth. Keep `MOBILE_LOGIN_ENABLED=false` unless MSG91 credentials (`MSG91_AUTH_KEY`, `MSG91_TEMPLATE_ID`) are configured.
- Copy `frontend/.env.example` to `frontend/.env.local` and ensure `NEXT_PUBLIC_AUTH_API_BASE_URL=http://localhost:5000/api/v1`.

### 4. Seed Starter Data (Optional, Idempotent)
```bash
npm --prefix backend-node run seed:packages
npm --prefix backend-node run seed:destinations
```

### 5. Run Development Servers
```bash
npm --prefix backend-node run dev
npm --prefix frontend run dev
```

### 6. Verification Commands
```bash
npm --prefix frontend run typecheck
npm --prefix frontend run build
npm --prefix backend-node test
```

---

## Scope & Known Guardrails

- **Authentication & Core Flows:** Email/username password login, signup email OTP, password recovery OTP, passwordless email OTP, Google OAuth2, CSRF/JWT session protection, user profiles, packages, bookings, reviews, contact inquiries, and notifications are implemented across `frontend/` and `backend-node/`.
- **Backend Phases 3–5 Implemented, Frontend UI Pending:** Catalog (`/destinations`, `/places`), trip/itinerary planner (`/trips`), saved travellers, emergency contacts, trip budget engine, safety resources, admin endpoints, and `PLANNING_ONLY` provider capability routes are implemented and tested in `backend-node/`, while dedicated frontend pages (`FE-03`–`FE-05`) remain pending.
- **Explicitly Disabled / External Gates:** Mobile SMS login remains disabled by default (`MOBILE_LOGIN_ENABLED=false`), live payments remain blocked (`POST /api/v1/payments` returns `503`), and live external supplier/AI integrations are not active.

---

## Key Documentation
- [HANDOVER.md](HANDOVER.md) — Detailed setup, environment, endpoints, and authentication handover notes
- [tracker.md](tracker.md) — Central status snapshot and milestone index
- [docs/project/ARCHITECTURE.md](docs/project/ARCHITECTURE.md) — Runtime architecture and decision history
- [docs/tracking/CURRENT_STATUS.md](docs/tracking/CURRENT_STATUS.md) — Latest verified status and next steps
- [docs/development/DEVELOPMENT_RULES.md](docs/development/DEVELOPMENT_RULES.md) — Repository guardrails and protected files
