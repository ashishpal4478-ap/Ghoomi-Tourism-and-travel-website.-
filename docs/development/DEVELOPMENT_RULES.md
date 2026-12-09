# GHOOMI — Engineering & Safety Rules

Consolidated from `rules.md`, `AGENTS.md`, `memory.md`, `HANDOVER.md`, and `tracker.md` handoff discipline.

---

## 1. Protected Files & Git Preservation Rules

- **DO NOT modify these 3 pre-existing legacy Java working-tree files** unless explicitly conducting a Java build/test task:
  1. `backend/BACKEND_FULL_AUDIT.txt`
  2. `backend/src/main/java/com/ghoomi/common/config/SecurityConfig.java` (`AuthenticationManager` bean fix)
  3. `backend/src/main/java/com/ghoomi/modules/auth/AuthService.java` (`@Lazy AuthenticationManager` fix)
- **Do NOT delete the legacy Java backend (`backend/`) or backup directories** until Phases 3–5 parity and explicit `CLN-01` sign-off.
- **Git Discipline:** Never commit `.env`, `.env.local`, credentials, API keys, or backup archives. Keep `consolidation/node-mongodb-migration` changes clean when branching/committing for review.

---

## 2. Security, Privacy & OTP Invariants

- **Never fake external delivery:** If SMTP (`MAIL_*`/`SMTP_*`) or SMS (`MSG91_AUTH_KEY`, `MSG91_TEMPLATE_ID`) is unconfigured, endpoints must return `503` and roll back any newly persisted OTP/pending record.
- **Never bypass mobile verification:** Keep `MOBILE_LOGIN_ENABLED=false` unless real SMS provider credentials are configured, and enforce `user.phoneVerified && user.phoneVerifiedAt` for password-based mobile login.
- **Zero OTP or Secret Logging:** Never print OTPs, tokens, password hashes, `JWT_SECRET`, `RESET_TOKEN_SECRET`, SMTP passwords, Google secrets, or `MSG91_AUTH_KEY`. Use `maskEmail()` / `maskPhone()`.
- **Anti-Enumeration:** Forgot password, resend signup OTP, email login OTP, mobile OTP, and password login must never confirm account existence/status to unauthenticated callers beyond explicit `EMAIL_NOT_VERIFIED` / `PHONE_NOT_VERIFIED` after valid credential checks.
- **RBAC & CSRF:** Registration and Google OAuth must never elevate roles to `ADMIN`. Partner signup creates `PARTNER_APPLICANT` only. All state-changing browser routes respect `csrfAndOriginGuard`.

---

## 3. Product Truthfulness & Status Hygiene

- **Provider Modes (`rules.md` R-01–R-10):** Clearly label unintegrated supplier data as `PLANNING_ONLY` / indicative. Never claim `CONFIRMED` booking or `SUCCEEDED` payment without authoritative provider/gateway proof (`POST /api/v1/payments` remains `503`).
- **Deterministic Budgets:** Store amounts in integer paise and compute totals deterministically server-side; AI recommendations are strictly advisory.
- **Documentation Integrity:** Update modular files under `docs/tracking/` (`CURRENT_STATUS.md`, `COMPLETED_TASKS.md`, `PENDING_TASKS.md`, `BUGS_AND_ISSUES.md`, `CHANGELOG.md`) after actual verified runs—never mark a feature `DONE` or tested without observed command/test evidence.
