# GHOOMI — Node.js + Express + MongoDB Atlas Backend

This is the centralized Node.js + Express + Mongoose backend for GHOOMI Tourism & Travels, connected to MongoDB Atlas database **`ghoomi_db`**.

The original Java Spring Boot + MySQL skeleton remains preserved separately in `../backend/` and backed up in `../backups/backend-java-mysql-2026-12-03/`.

## 1. Environment Setup

1. Open `backend-node/.env` (created from `.env.example`, ignored by Git).
2. Replace `YOUR_PASSWORD` in `MONGODB_URI` with your actual MongoDB Atlas password:
   ```env
   MONGODB_URI=mongodb+srv://dbghoomi:YOUR_PASSWORD@ghoomi.94jveet.mongodb.net/ghoomi_db?retryWrites=true&w=majority
   ```
3. (Optional, required for Forgot Password email OTP delivery) configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, and `SMTP_FROM`.
4. (Required for Google OAuth 2.0) configure Google Cloud Console and `backend-node/.env`:
   - **Authorized JavaScript origin:** `http://localhost:3000`
   - **Authorized redirect URI:** `http://localhost:5000/api/v1/auth/oauth/google/callback` (do **not** use `/api/v1/auth/google/callback`)
   - Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_OAUTH_REDIRECT_URI=http://localhost:5000/api/v1/auth/oauth/google/callback`, and `OAUTH2_FRONTEND_REDIRECT_URI=http://localhost:3000/login` in `backend-node/.env`.

## 2. Run & Test Commands

```powershell
# Install dependencies (already installed)
npm.cmd --prefix backend-node install

# Optional: seed curated planning packages (insert-only, non-destructive)
npm.cmd --prefix backend-node run seed:packages

# Run backend API & MongoDB tests
npm.cmd --prefix backend-node test

# Start backend server (http://localhost:5000)
npm.cmd --prefix backend-node start
```

## 3. Centralized Database & Collections (`ghoomi_db`)

- `users` (unique indexes on normalized `email` and `phone`)
- `bookings` (user-scoped, unique `bookingCode`, idempotency + duplicate-trip guard)
- `packages` (unique `slug`)
- `payments` (unique `transactionRef`; no card numbers/CVV stored)
- `reviews` (authenticated user reference, 1–5 rating)
- `contact_messages` (guest & authenticated contact submissions)
- `notifications` (user-scoped account, security, and booking notifications)
