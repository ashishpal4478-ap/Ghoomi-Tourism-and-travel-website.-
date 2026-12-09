# GHOOMI — Bugs, Issues & External Blockers

---

## 1. Active External Blockers

| ID | Severity | Issue / Dependency | Impact | Current Guard / Status |
|---|---|---|---|---|
| **`BLK-SMS`** | High | Real `MSG91_AUTH_KEY` and DLT `MSG91_TEMPLATE_ID` absent in `backend-node/.env` | Live SMS OTP cannot send | `send-otp` returns `503`; `MOBILE_LOGIN_ENABLED=false` keeps unconfigured mobile login blocked |
| **`BLK-002`** | High | Live flight/rail/bus/cab/hotel supplier agreements and API keys absent | Live quotes & instant booking unavailable | `Provider` registry enforces `PLANNING_ONLY` default; `/providers/manual-starter` provides honest fallback |
| **`BLK-003`** | High | Payment gateway merchant credentials & webhooks absent | Cannot process online charges | `POST /api/v1/payments` returns `503` |
| **`BLK-004`** | Medium | AI planner provider & quota policy unselected | Automated AI trip generation disabled | `AI_PLANNER_PLACEHOLDER` remains `PLANNING_ONLY` |
| **`BLK-005`–`007`** | Medium/High | Final media licensing, `hero.mp4` optimization, pilot market selection & legal/privacy review | Commercial public deployment blocked | Internal / beta planning focus only |
| **`SEC-009` / `SEC-010` Infra** | Medium | Multi-instance Redis rate-limiter (`rate-limit-redis`), reverse-proxy `TRUST_PROXY`, and hardware/TOTP Admin MFA absent externally | Process-local rate limits & 15m session-freshness step-up | Deployment requires Redis + proxy header stripping + MFA for commercial prod |
| **`SEC-017`** | Medium | MongoDB Atlas cloud controls (TLS, least-privilege DB RBAC, encrypted backups, IP allowlist) unverified externally | Cloud security unverified locally | Manual verification required in MongoDB Atlas Cloud Console before production |
| **`SEC-015` / `SEC-016`** | Low | Duplicate `SMTP_*` lines in local `backend-node/.env` and 6 gitignored `.bak`/`.pre-email-backup` files in `frontend/src/` | Minor config/workspace clutter | Preserved untouched per safety rules; clean manually at handover |

---

## 2. Resolved Technical Debt & Security Remediation (`2026-12-08` to `2026-12-09`)

- **Security Audit Remediations (`SEC-001`–`SEC-014`):** Fixed conditional CSRF bypass (`csrf.js` + `auth.js` + `auth-api.ts` `/csrf` init), enforced `MOBILE_LOGIN_ENABLED=false` across `/auth/mobile/*` while adding separate authenticated `/users/phone/*` verification, blocked unverified email edits on `/users/profile` in favor of step-up + OTP `/users/email/change-request` & `/change-verify`, upgraded vulnerable backend dependencies (`mongoose@9`, `nodemailer@10`, `zod@4` -> `0` npm audit vulns), added anti-enumeration cooldowns + dummy hash timing parity, configured Next.js CSP/security headers + `middleware.ts`, locked down `Trip.preferences`, enforced OAuth `email_verified === true` + `googleSub` consistency + `accounts.google.com` host lock, added Admin 15m step-up/peer protection/IP+UA forensics/`adminLimiter`, configured `TRUST_PROXY`, masked duplicate DB PII logs, derived `Booking.totalAmountMinor` server-side, and pinned JWT `HS256`.

- **`Notification` redundant `user_1` index (`DB-01`):** Verified prefix overlap with `{ user: 1, createdAt: -1 }`, removed `index: true` on `user`, added `{ user: 1, read: 1 }`.
- **Missing sort/query indexes (`DB-01`):** Added indexes on `users`, `bookings`, `packages`, `payments`, `reviews`, and `contact_messages`.
- **Silent `packageId` drop (`DB-02`):** Replaced silent `null` fallback in `bookingRoutes.js` & `reviewRoutes.js` with `resolveOptionalPackageId()` (`400` malformed ID / `404` non-existent package).
- **Central `CastError` handling & DB listeners (`DB-02`):** Added `CastError` -> `400` in `errorHandler.js`, runtime `error`/`disconnected` listeners + multi-collection duplicate checks in `db.js`, and shared regex/integer helpers in `normalize.js`.
- **Pre-existing Legacy Java Uncommitted Diffs (`BACKEND_FULL_AUDIT.txt`, `SecurityConfig.java`, `AuthService.java`):** Preserved strictly untouched per safety rules.
