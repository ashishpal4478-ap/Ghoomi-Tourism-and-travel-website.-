# GHOOMI — Database Schema & Consolidation Design (MongoDB / Mongoose)

**Audit Date:** 2026-12-05  
**Target Database:** MongoDB (`ghoomi_db`, Mongoose 8.12 ODM)  
**Legacy Reference Inspected:** MySQL 8.4 LTS (`ghoomi_dev`, Flyway `V1` 24 tables + `V2` `otp_records`)

---

## 1. Existing MongoDB Collections (`backend-node/src/models/` @ `c32f8da`)

| Collection | Model File | Current Fields | Existing Indexes | Identified Issues & Recommendations |
|---|---|---|---|---|
| `users` | `User.js` | `name`, `email`, `phone` (required!), `passwordHash` (`select: false`), `accountType`, `role` (`USER`/`PARTNER_APPLICANT`/`ADMIN`), `businessCategories`, `businessDetails`, `preferences`, `passwordResetOtp` (`otpHash`, `expiresAt`, `attempts`, `used`, `lastSentAt`), `isActive`, `lastLoginAt`, `timestamps` | `uniq_user_email` (`email: 1`), `uniq_user_phone` (`phone: 1`) | 1. Make `phone` optional + `sparse: true` on `uniq_user_phone` so Google OAuth2 users can sign up before providing mobile.<br>2. Add `emailVerifiedAt`, `authProviders` (`['local', 'google']`), `googleSub` (sparse unique), and `tokenVersion` (number, default `0`) for session revocation.<br>3. `role` enum missing `'SUPPORT'` / `'SUPER_ADMIN'` if admin escalation roles are needed later. |
| `bookings` | `Booking.js` | `bookingCode`, `user` (ref `User`), `packageId` (ref `Package`), `serviceName`, `serviceCategory`, `customerName`, `customerEmail`, `customerPhone`, `travelDate`, `pickupLocation`, `destination`, `travellerCount`, `passengers[]`, `notes`, `status` (`PENDING_REVIEW`, `CONFIRMED_BY_PROVIDER`, `CANCELLED`), `paymentStatus` (`UNPAID`, `VERIFIED_PAID`, `FAILED`), `idempotencyKey`, `timestamps` | `uniq_booking_code`, `uniq_user_idempotency_key` (partial string), `{ user, serviceName, destination, travelDate, status }` | 1. Add optional `tripId` (ref `Trip`) to link bookings to Trip Hub.<br>2. Add `availabilityMode` (`PLANNING_ONLY` / `REDIRECT` / `DIRECT_BOOKING`) & `externalReference` / `providerTermsUrl` per PRD truth rules.<br>3. Add compound index `{ user: 1, createdAt: -1 }` for faster `GET /bookings` sort. |
| `packages` | `Package.js` | `slug`, `title`, `category`, `destination`, `durationDays`, `estimatedPriceInr`, `availabilityMode`, `summary`, `highlights[]`, `isActive`, `timestamps` | `uniq_package_slug`, `{ category: 1, destination: 1 }` | 1. Store `estimatedPriceMinor` (integer paise) alongside or instead of float INR to comply with TRD integer-money rules.<br>2. Link optional `destinationId` (ref `Destination`) and `contentSource` metadata. |
| `payments` | `Payment.js` | `user`, `booking`, `transactionRef`, `gateway`, `amountPaise`, `currency`, `status` (`INITIATED`, `VERIFIED`, `FAILED`), `verifiedAt`, `timestamps` | `uniq_payment_tx_ref`, `user: 1`, `booking: 1` | Good foundation (`amountPaise` integer, no card data). Add `idempotencyKey` (`unique` sparse) and `webhookEventId` before enabling any live gateway. |
| `reviews` | `Review.js` | `user`, `packageId`, `destinationOrService`, `rating` (1–5), `title`, `comment`, `timestamps` | `user: 1`, `createdAt: -1` | Add optional `destinationId` (ref `Destination`), `status` (`PUBLISHED`/`HIDDEN` moderation), and `{ destinationId: 1, createdAt: -1 }` index. |
| `contact_messages` | `ContactMessage.js` | `user` (nullable), `name`, `email`, `phone`, `subject`, `message`, `status` (`NEW`, `IN_REVIEW`, `RESOLVED`), `timestamps` | `user: 1`, `createdAt: -1` | Add `assignedTo` (ref `User`), `category`, `tripId` (optional), or separate `support_tickets` collection for authenticated trip support. |
| `notifications` | `Notification.js` | `user`, `type` (`ACCOUNT`, `BOOKING`, `SECURITY`, `SYSTEM`), `title`, `message`, `read`, `timestamps` | `{ user: 1, createdAt: -1 }` | Add `relatedTripId` / `relatedBookingId` / `channel` (`IN_APP`/`EMAIL`) and `{ user: 1, read: 1, createdAt: -1 }` index. |

---

## 2. New MongoDB Collections Required (Migrated from Java/MySQL & PRD)

### 2.1 Migrated from Java (`integration/rehan-backend`)

1. **`destinations`** *(from `Destination.java`)*
   - Fields: `slug` (unique, lowercase), `name`, `stateRegion`, `countryCode` (2-char uppercase), `latitude`, `longitude`, `summary`, `contentSource`, `imageLicenseRef`, `active` (boolean), `timestamps`.
   - Indexes: `{ slug: 1 }` unique; `{ active: 1, name: 1 }`; text index on `{ name: 'text', stateRegion: 'text', summary: 'text' }` for keyword search.
2. **`places`** *(from `Place.java`)*
   - Fields: `destinationId` (ref `Destination`), `name`, `category` enum `['ATTRACTION', 'RESTAURANT', 'ACTIVITY', 'OTHER']`, `addressLabel`, `latitude`, `longitude`, `description`, `sourceName`, `sourceUrl`, `infoVerifiedAt`, `openingHours` (Mixed/structured), `estimatedCostMinor` (integer paise >= 0), `currency` (`INR`), `active` (boolean), `timestamps`.
   - Indexes: `{ destinationId: 1, active: 1, category: 1 }`; `{ category: 1, active: 1 }`; text index on `{ name: 'text', description: 'text' }`.
3. **`trips`** *(from `Trip.java`)*
   - Fields: `owner` (ref `User`, required), `destinationId` (ref `Destination`, nullable), `title`, `originLabel`, `destinationLabel`, `startDate` (`Date` UTC day), `endDate` (`Date`), `timezone` (default `'Asia/Kolkata'`), `travelerCount` (1–50), `planMode` (`'BUDGET'|'BALANCED'|'COMFORT'|'CUSTOM'`), `targetBudgetMinor` (integer >= 0), `currency` (`'INR'`), `ownVehicle` (boolean), `alreadyHaveStay` (boolean), `preferences` (Mixed object `{}`), `status` (`'DRAFT'|'PLANNED'|'ACTIVE'|'COMPLETED'|'CANCELLED'`), `version` (integer >= 1, optimistic lock counter), `timestamps`.
   - Indexes: `{ owner: 1, updatedAt: -1 }`, `{ owner: 1, status: 1, updatedAt: -1 }`.
4. **`itinerary_days`** *(from `ItineraryDay.java`)*
   - Fields: `tripId` (ref `Trip`, required), `dayDate` (`Date`), `dayIndex` (integer >= 1), `title`, `timestamps`.
   - Indexes: `{ tripId: 1, dayIndex: 1 }` unique, `{ tripId: 1, dayDate: 1 }` unique.
5. **`itinerary_items`** *(from `ItineraryItem.java`)*
   - Fields: `tripId` (ref `Trip`, required — denormalized for fast cascade/ownership checks), `itineraryDayId` (ref `ItineraryDay`, required), `placeId` (ref `Place`, nullable), `itemOrder` (integer >= 0), `category`, `title`, `plannedStart` (`HH:mm`), `plannedEnd` (`HH:mm`), `notes`, `estimateMinor` (integer >= 0), `currency`, `verificationStatus` (`'USER_PLANNED'|'AI_SUGGESTION'|'PROVIDER_LISTED'|'VERIFIED'`), `sourceRef`, `timestamps`.
   - Indexes: `{ itineraryDayId: 1, itemOrder: 1 }` unique (or ordered query index), `{ tripId: 1 }`.
6. **`otp_records`** *(optional migration from `OtpRecord.java` if decoupling OTPs from `User`)*
   - Fields: `email`, `otpHash`, `purpose` (`'PASSWORD_RESET'|'EMAIL_VERIFY'`), `expiresAt` (MongoDB TTL index `expireAfterSeconds: 86400` after expiry for automatic cleanup), `used` (boolean), `attempts` (number 0–5), `createdAt`.
   - Indexes: `{ email: 1, purpose: 1, createdAt: -1 }`, `{ expiresAt: 1 }` TTL.
7. **`saved_travellers`** & **`emergency_contacts`** *(from `SavedTraveller.java`, `EmergencyContact.java`)*
   - Either embedded arrays inside `User` (bounded max 20 travellers, max 5 emergency contacts) OR dedicated collections `{ owner: ObjectId, ... }` indexed by `{ owner: 1 }`.

### 2.2 Future Partition 1 Collections (From `V1__ghoomi_partition1_initial_schema.sql`)
- `trip_budget_items` (line-item estimates in paise per category & trip)
- `providers` & `provider_offers` (launch modes & expiring quote snapshots)
- `ai_plan_runs` (AI prompt/model provenance & status)
- `support_tickets`, `safety_resources`, `user_consents`, `audit_logs`

---

## 3. Data Consistency & Database Audit Findings

1. **`autoIndex: false` + Pre-Index Duplicate Check:** `backend-node/src/config/db.js` wisely checks for duplicate user emails/phones before calling `syncIndexes()`. Preserve this pattern for all newly added unique indexes (`destinations.slug`, `itinerary_days.{tripId,dayIndex}`).
2. **Cascade Deletes in MongoDB:** Unlike MySQL InnoDB (`ON DELETE CASCADE`), MongoDB does not automatically cascade deletes. Deleting a `Trip` in Node **must** delete associated `ItineraryDay` and `ItineraryItem` documents (use `Promise.all` or MongoDB multi-document transaction if replica set/Atlas supports it).
3. **Money Representation Drift:** Node `Package` currently stores `estimatedPriceInr` (rupees), while `Payment` stores `amountPaise` and Java `Place`/`Trip`/`ItineraryItem` store `*Minor` (paise). Standardize all new financial/budget models on integer minor units (`*Minor` / `amountPaise`).
4. **Concurrency Control (`Trip.version`):** Java JPA uses `@Version`. In Mongoose, explicitly filter by `{ _id: tripId, owner: userId, version: expectedVersion }` with `$inc: { version: 1 }` on updates (returning `409 Conflict` when matchedCount is 0 while trip exists).
