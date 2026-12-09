# GHOOMI — Project Overview

**Active Branch:** `consolidation/node-mongodb-migration`  
**Brand Statement:** *"You Enjoy the Journey. Ghoomi Manages the Journey."* · **Vision:** *"From Home to Home."*  
**Authoritative Active Stack:** Next.js `16.5.0` (React `19`, TypeScript) · Node.js + Express (`backend-node/`) · MongoDB (`ghoomi_db`)  
**Temporary Reference:** `backend/` (Java 21 / Spring Boot / MySQL 8.4 preserved until Phases 3–5 migration completes)

---

## 1. Product Scope & Release Partitions

Ghoomi partitions scope cleanly so external partner dependencies never masquerade as live integrations:

| Partition | Stage | Scope Summary |
|---|---|---|
| **Partition 1 — Initial Release** | Active development target | Secure accounts & recovery, profiles, destination/place/food/activity discovery, trip planning & budget transparency, curated booking workflow (`PLANNING_ONLY` where live APIs lack authorization), notifications, basic safety & admin foundations |
| **Partition 2 — Operational Expansion** | Future / requires explicit approval | Expanded live provider checkout/refunds, collaborative planning, consent-based tracking, richer partner workflows |
| **Partition 3 — Ecosystem** | Future / long-term | Recovery intelligence, Back-to-Home, advanced SOS, contextual AI, community/marketplace |

### Source Initial-Page Coverage Groups (55 Source Entries -> Reusable App Routes)

- **Foundation (1–7):** Landing (`/`), auth (`/login`, `/signup`, `/verify-otp`, `/forgot-password`, `/reset-password`, `/oauth/complete`), `/profile`, `/dashboard` *(Implemented on active stack)*
- **Booking, Reviews & Contact (existing Node slices):** `/bookings`, `/reviews`, `/contact`, notifications API *(Implemented on active stack; `/bookings` uses `PLANNING_ONLY` / manual review workflow)*
- **Trip & AI Discovery (8–17):** Destination catalog, trip wizard, AI/manual planner, deterministic budget, saved trips *(Destination/Trip implemented in legacy Java `backend/`; pending Node migration in Phases 3–4)*
- **Transport (18–31) & Accommodation (32–38):** Multi-modal search/compare, Own Vehicle / Already Have Stay skip paths *(`PLANNING_ONLY` until authorized supplier APIs exist)*
- **Food & Activities (39–44):** Destination attractions, restaurants, activities *(Implemented in Java `Place`; pending Phase 3 Node migration)*
- **Operations, Safety & Admin (45–55):** Payment guard (`503`), safety resources, multi-emergency contacts, admin audit controls *(Pending Phase 5 Node migration)*

---

## 2. Provider Authorization & Truthfulness Matrix

| Provider Category | Contract / Permission | Actual Source / State | Safe Mode | Next Action |
|---|---|---|---|---|
| **Flights / Rail / Buses / Cabs / Hotels** | Unverified | Unverified | `PLANNING_ONLY` | Obtain vendor agreements & API rights before enabling live quotes/checkout |
| **AI Trip Planner** | Unverified | Unverified | Manual / deterministic starter planned | Select provider, quotas, and privacy policy |
| **Payment Gateway** | Unverified | `POST /api/v1/payments` returns `503` | Disabled (`BLOCKED`) | Complete merchant onboarding & webhook verification |
| **Outbound Email (OTP)** | SMTP configured locally | Nodemailer SMTP in `backend-node/src/utils/mailer.js` | Mocked verified; live inbox pending | Run live browser/inbox verification against `SMTP_*` credentials |
| **SMS OTP (Mobile Login)** | MSG91 adapter ready | `backend-node/src/utils/smsProvider.js` (creds unset locally) | Disabled (`MOBILE_LOGIN_ENABLED=false`) | Add `MSG91_AUTH_KEY` & DLT `MSG91_TEMPLATE_ID` before enabling |
| **Google OAuth 2.0** | Configured locally | `backend-node/src/services/oauthService.js` | Redirect + popup (`/oauth/complete`) code ready | Execute live Google Consent Screen browser test (`P2-05`) |

---

## 3. Master Milestone & Release Gate Summary

### Partition 1 Milestones
- `M0` — Repo audit & consolidation decisions: **Tested**
- `M1` — Foundation & identity (Auth, CSRF, JWT, OTPs, OAuth): **In progress** (Core implemented & `81/81` tests pass; live SMS/OAuth/inbox E2E pending)
- `M2` — Trip & editorial discovery: **Pending Phase 3–4 migration** (Java prototype tested earlier; Node migration queued)
- `M3`–`M6` — AI/budget engine, supplier marketplace, safety/admin, release hardening: **Not started / Blocked on external approvals**

### Release Readiness Gates (`REL-01`–`REL-17`) & Acceptance Checks (`CHK-01`–`CHK-17`)
- **Verified (`REL-01`–`REL-03`, `REL-08`, `REL-09`; `CHK-01`–`CHK-03`):** Auth/session/recovery lifecycle, strict tenant/user resource isolation, Java Trip & Destination tests, Node Auth/Security/OAuth/Booking/Notification suites (`81/81` pass).
- **Pending Live / Future Phases (`REL-04`–`REL-07`, `REL-10`–`REL-17`; `CHK-04`–`CHK-17`):** AI/manual fallback parity on Node, deterministic minor-paise budget, live supplier mode verification, payment gateway confirmation, admin audit routes, accessibility/responsive browser QA, staging backups & legal review.
