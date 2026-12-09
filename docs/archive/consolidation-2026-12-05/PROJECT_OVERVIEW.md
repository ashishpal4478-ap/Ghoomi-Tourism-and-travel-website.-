# GHOOMI — Project Overview (Consolidated Audit Edition)

**Audit Date:** 2026-12-05  
**Final Technology Stack Decision:** Next.js + React (Frontend) · Node.js + Express.js (Backend) · MongoDB / Mongoose (Database)  
**Active Checked-Out Branch During Audit:** `integration/rehan-backend` (`0793e85` + local `SecurityConfig` / `AuthService` / `tracker.md` fixes)  
**Reference Integration Branch Inspected (Read-Only):** `origin/main` (`c32f8da`)

---

## 1. Product Vision & Scope

**Ghoomi** (*"You Enjoy the Journey. Ghoomi Manages the Journey."*, *"From Home to Home."*) is a unified travel discovery, itinerary planning, budgeting, and authorized booking/handoff platform targeting an **India-first** release (`INR` primary currency).

As defined in [`prd.md`](../prd.md) and the 53-page [`Ghoomi_Working_Platform_Master.pdf`](../database/reference/Ghoomi_Working_Platform_Master.pdf), delivery is divided into three partitions:

- **Partition 1 (Active Build Scope — Pre-First-Deployment):** Authentication & account isolation, profile & saved travellers, destination/food/activity discovery, trip creation wizard, editable day-wise itinerary + AI/manual fallback, deterministic budget engine, unified trip hub, search verticals (flights/trains/buses/cabs/stays) with honest launch modes (`PLANNING_ONLY`, `REDIRECT`, `LIVE_SEARCH_EXTERNAL_CHECKOUT`, `DIRECT_BOOKING`), initial booking requests & payment status tracking, basic safety/emergency contacts, notifications, customer support, and admin foundation.
- **Partition 2 (Post-Deployment):** Expanded direct supplier bookings, automated cancellations/refunds, gateway settlements, group trip collaboration, consent-based family monitoring, live trip event feeds, booking document workspace, and partner portal.
- **Partition 3 (Long-Term Ecosystem):** Intelligent disruption recovery, Back-to-Home orchestration, SOS workflows, contextual AI assistant, weather/event intelligence, group expense splitting, offline essentials, public community feed, partner marketplace, and memberships.

---

## 2. Current Repository Reality (Multi-Developer State)

The repository currently holds **two diverged Git branches** and **two distinct backend implementations** plus **two frontend states**:

| Stream | Developer / Source | Branch / Location | Stack | Key Contents |
|---|---|---|---|---|
| **Stream A (Active Decision Stack)** | Satyam Mishra | `origin/main` (`c32f8da`) | Node.js 22+ / Express 4.21 / Mongoose 8.12 (MongoDB Atlas `ghoomi_db`) + Next.js 16.4.3 | `backend-node/` (auth, OTP password reset, user profile, packages, bookings, payments stub, reviews, contact messages, notifications, 2 test files) + expanded `frontend/` (`/bookings`, `/reviews`, `/contact`, `/profile`, `AppShell`, `ToastProvider`) |
| **Stream B (Legacy Stack with Advanced Partition 1 Modules)** | Rehan | `integration/rehan-backend` (`0793e85` + local uncommitted fixes) | Java 21 / Spring Boot 3.4.3 / JPA / Flyway / MySQL 8.4 (`ghoomi_dev`) + Next.js 16.4.3 | `backend/` (Auth, Spring Session + CSRF, Google OAuth2 client, `JavaMailSender` HTML/text OTP emails, `Trip` + `ItineraryDay` + `ItineraryItem` CRUD with optimistic locking & date scaffolding, `Destination` + `Place` catalog with category/keyword filters, 7 test classes = 30 tests) + auth-only `frontend/` |
| **Snapshots / Backups** | Both | Outside Git & inside repo | Mixed | `../Ghoomi-SAFE-BACKUP-20261109` (pre-IMP-04 Java snapshot), `backups/before-auth-20261107-013626`, `ghoomi-backup-20261107-012450`, `backend/entity-backup-20261107-003410`, and `backups/backend-java-mysql-2026-12-03` (on `origin/main`, containing only the early `0f9e150` skeleton) |

> **Critical Audit Finding:** `backups/backend-java-mysql-2026-12-03` on `origin/main` was copied from commit `0f9e150` and **does not contain** Rehan's later commits (`8e334b4` OAuth2 + Trip Wizard, `9abc331` Forgot-Password OTP + Destinations/Places/Itinerary Items, `0793e85` JavaMailSender HTML OTP, or the local `SecurityConfig`/`AuthService` `AuthenticationManager` fix). Those implementations live exclusively on `integration/rehan-backend`.

---

## 3. Repository Root Folder & File Inventory

| Path | Branch | Responsibility | Audit Notes |
|---|---|---|---|
| `frontend/` | Both (diverged) | Next.js 16 + React 19 + TypeScript + Tailwind v4 UI | `origin/main` adds `bookings`, `reviews`, `contact`, `profile`, `AppShell`, `ToastProvider`, `ghoomi-api.ts`; `integration/rehan-backend` has CSRF + OAuth2 callback handling in `auth-api.ts` & `login-form.tsx` plus 6 `.bak`/`.pre-email-*` backup files |
| `backend-node/` | `origin/main` (`c32f8da`) | Target Node.js + Express + Mongoose REST API (port `5000`) | Active target backend; needs migration of Java features (Trips, Itinerary Days/Items, Destinations, Places, Google OAuth2, Saved Travellers, Emergency Contacts, etc.) |
| `backend/` | `integration/rehan-backend` & `origin/main` (old) | Java Spring Boot + MySQL backend (port `8080`) | Complete Partition 1 source for Auth, OAuth2, Email OTP, Trips, Days, Items, Destinations, Places on `integration/rehan-backend` |
| `database/` | Both | SQL reference schema (`V1__ghoomi_partition1_reference.sql`) and master 53-page PDF (`Ghoomi_Working_Platform_Master.pdf`) | Reference specification; MySQL DDL remains useful for designing Mongoose schemas & invariants |
| `backups/` | Both | Historical snapshots (`before-auth-20261107-013626`, `backend-java-mysql-2026-12-03`) | Duplicate archive directories |
| `ghoomi-backup-20261107-012450/` | Both | Earlier 2026-11-07 backup of Java skeleton & `auth-api.ts` | Redundant archive |
| `README.md`, `AGENTS.md`, `rules.md`, `memory.md`, `tracker.md`, `prd.md`, `trd.md`, `Backend Schema.md`, `App Flow.md`, `Implementation plan.md`, `UI-UX design Brief.md` | Both | Product & engineering specification pack | Written originally for MySQL + Spring Boot (`AGENTS.md`, `rules.md`, `trd.md`); requires alignment note for the final Node.js + Express + MongoDB decision |
| `FILE_MAP.txt`, `ghoomi-auth-audit.txt`, `ghoomi-source-audit.txt`, `backend/BACKEND_FULL_AUDIT.txt` | Both | Prior point-in-time audit/manifest dumps | Historical inspection outputs (~548 KB combined) |

---

## 4. Consolidation Goal

Consolidate all verified work from **both** branches into a single unified **Next.js + React + Node.js + Express + MongoDB** architecture:
1. Preserve Satyam's `backend-node/` core modules (`auth`, `users/profile`, `packages`, `bookings`, `payments` guard, `reviews`, `contact`, `notifications`) and all new frontend pages/popups (`/bookings`, `/reviews`, `/contact`, `/profile`, `AppShell`, `ToastProvider`).
2. Migrate all missing Rehan Java features into `backend-node/` (Google OAuth2 flow + callback handling, Trip CRUD + optimistic locking + day scaffolding, Itinerary Days & Items CRUD, Destination & Place catalog with food/attraction/activity filters, rich HTML + plain-text OTP email templates, Saved Travellers, multi-record Emergency Contacts, unified API response envelope/error handling, CSRF or equivalent cookie-origin hardening).
3. Build missing frontend pages/integrations for Destinations/Places discovery, Trip Wizard, Itinerary Editor, and Unified Trip Hub, and resolve the `auth-api.ts` contract mismatch between Rehan's auth UI and Satyam's Node backend.
