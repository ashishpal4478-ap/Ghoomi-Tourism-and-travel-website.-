# GHOOMI — Database Guide (MongoDB `ghoomi_db`)

**Active Database:** MongoDB (`ghoomi_db`) via Mongoose `9.13.3+` (`autoIndex: false`, `autoCreate: false`, `maxPoolSize: 20`, `minPoolSize: 2`, `socketTimeoutMS: 30000`; safe index sync & `disconnectFromDatabase()` in `backend-node/src/config/db.js`).
**Connection Safety:** `registerDatabaseListeners()` logs sanitized runtime `error` / `disconnected` events without exposing URIs or credentials, `inspectUserDuplicates()` masks PII (`maskEmail`/`maskPhone`), list queries enforce bounded `.limit()` defaults (`maxLimit: 100`), and `cancelBooking` uses atomic `findOneAndUpdate` against confirmation/payment races. *(Note: Multi-document date-rebuild cascades remain sequential when running on standalone MongoDB without a replica set).*
**Cloud Requirements (`SEC-017` — Manual Atlas Verification Needed):** Ensure MongoDB Atlas enforces TLS, least-privilege DB user RBAC, encrypted automated backups, and restricted IP allowlists in the Atlas Console before production deployment.

---

## 1. Complete Collections, Models & Indexes

| Collection | Model | Key Indexes & Notes |
|---|---|---|
| `users` | `User.js` | `uniq_user_email`, `uniq_user_username` (partial collation `en` strength `2`), `uniq_user_phone` (partial), `uniq_user_google_sub` (partial), `{ isActive: 1, role: 1 }` |
| `notifications` | `Notification.js` | `{ user: 1, createdAt: -1 }`, `{ user: 1, read: 1 }` *(redundant `user_1` removed)* |
| `bookings` | `Booking.js` | `uniq_booking_code`, `uniq_user_idempotency_key` (partial), composite dup key, `{ user: 1, createdAt: -1 }`, `{ packageId: 1 }`, `{ status: 1, travelDate: 1 }` |
| `packages` | `Package.js` | `uniq_package_slug`, `{ category: 1, destination: 1 }`, `{ isActive: 1, category: 1, createdAt: -1 }`, `{ isActive: 1, createdAt: -1 }` |
| `payments` | `Payment.js` | `uniq_payment_tx_ref`, `{ user: 1, createdAt: -1 }`, `{ booking: 1, status: 1 }` |
| `reviews` | `Review.js` | `{ createdAt: -1 }`, `{ packageId: 1, createdAt: -1 }` |
| `contact_messages` | `ContactMessage.js` | `{ createdAt: -1 }`, `{ status: 1, createdAt: -1 }`, `{ user: 1, createdAt: -1 }` |
| `destinations` | `Destination.js` | `uniq_destination_slug`, `{ active: 1, name: 1 }`, `destination_text_search` (`name`, `stateRegion`, `summary`) |
| `places` | `Place.js` | `{ destination: 1, active: 1, category: 1, name: 1 }`, `{ active: 1, category: 1, name: 1 }`, `place_text_search` (`name`, `description`, `addressLabel`) |
| `trips` | `Trip.js` | `{ owner: 1, updatedAt: -1 }`, `{ owner: 1, status: 1, updatedAt: -1 }` |
| `itinerary_days` | `ItineraryDay.js` | `uniq_trip_day_index` (`{ trip: 1, dayIndex: 1 }`), `{ trip: 1, dayDate: 1 }` |
| `itinerary_items` | `ItineraryItem.js` | `{ itineraryDay: 1, itemOrder: 1 }`, `{ trip: 1, itineraryDay: 1 }` |
| `saved_travellers` | `SavedTraveller.js` | `{ owner: 1, createdAt: -1 }` |
| `emergency_contacts` | `EmergencyContact.js` | `{ owner: 1, createdAt: -1 }`, `{ owner: 1, contactPhoneE164: 1 }` |
| `trip_budget_items` | `TripBudgetItem.js` | `{ trip: 1, owner: 1, category: 1 }`, `{ owner: 1, createdAt: -1 }` |
| `safety_resources` | `SafetyResource.js` | `uniq_safety_slug`, `{ isActive: 1, priority: 1, title: 1 }`, `{ category: 1, region: 1 }` |
| `audit_logs` | `AuditLog.js` | `{ createdAt: -1 }`, `{ actor: 1, createdAt: -1 }`, `{ targetModel: 1, targetId: 1 }` |
| `providers` | `Provider.js` | `uniq_provider_code`, `{ isActive: 1, vertical: 1 }` |
| `wishlist_items` | `WishlistItem.js` | `uniq_user_wishlist_item` (`{ user: 1, itemType: 1, targetId: 1 }` unique), `{ user: 1, createdAt: -1 }` |

---

## 2. Integrity & Financial Standards

- **Monetary Amounts in Integer Minor Paise:** `Place.estimatedCostMinor`, `Package.estimatedPriceMinor`, `Trip.targetBudgetMinor`, `ItineraryItem.estimateMinor`, `TripBudgetItem.amountMinor`, `Booking.totalAmountMinor`, and `Payment.amountPaise` all enforce non-negative integer minor paise via `isSafeIntegerMinor()` (`utils/normalize.js`). `budgetCalc.js` computes totals purely in integer arithmetic.
- **Strict Reference Validation:** Optional `packageId` (`Booking`, `Review`) validates via `resolveOptionalPackageId()` (`400` malformed / `404` missing); Mongoose `CastError` returns HTTP `400` centrally via `errorHandler.js`.
- **Cascade Deletes & Owner Isolation:** Deleting a `Trip` cascades to `ItineraryItem`, `ItineraryDay`, and `TripBudgetItem`. Private queries scope directly by `{ owner: req.user._id }` (returning `404` to non-owners).
