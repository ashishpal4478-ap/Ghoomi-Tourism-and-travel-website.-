# GHOOMI — Consolidated API Documentation (`/api/v1`)

**Audit Date:** 2026-12-05  
**Base URL (Target Node.js Backend):** `http://localhost:5000/api/v1`  
**Legacy Java Base URL (Reference Only):** `http://localhost:8080/api/v1`  
**Auth Transport:** `HttpOnly` Cookie (`ghoomi_session`) with `credentials: 'include'` (or `Authorization: Bearer <token>`)

---

## 1. Existing Node.js Endpoints (`backend-node/` @ `c32f8da`)

### 1.1 Health
| Method | Endpoint | Auth | Request / Query | Response & Status |
|---|---|---|---|---|
| `GET` | `/api/v1/health` | Public | None | `200 UP` (`{ success: true, data: { status, service, database: { state, connected }, timestamp } }`) or `503 DEGRADED` if Mongo disconnected |

### 1.2 Authentication & Recovery (`/api/v1/auth`)
| Method | Endpoint | Auth | Payload / Cookies | Response & Status |
|---|---|---|---|---|
| `POST` | `/api/v1/auth/register` | Public (Rate limited) | `{ name, email, phone, password, accountType?, businessCategories?, businessDetails? }` | `201 Created`, sets `ghoomi_session` cookie, returns `{ success: true, message, user }`. `409` on duplicate email/phone. |
| `POST` | `/api/v1/auth/login` | Public (Rate limited) | `{ email, password, rememberMe? }` | `200 OK`, sets `ghoomi_session` cookie (`1d` or `7d`), returns `{ success: true, message, user }`. `401` on invalid credentials. |
| `POST` | `/api/v1/auth/logout` | Public | Clears `ghoomi_session` & `ghoomi_reset_grant` cookies | `200 OK` `{ success: true, message }` |
| `GET` | `/api/v1/auth/me` | Required (`requireAuth`) | `ghoomi_session` cookie or Bearer | `200 OK` `{ success: true, user }` or `401` |
| `POST` | `/api/v1/auth/password/forgot` | Public (OTP rate limited) | `{ email }` | `200 OK` (`retryAfterSeconds: 60`), `429` cooldown (`<60s`), `503` SMTP not configured, `502` SMTP send failure |
| `POST` | `/api/v1/auth/password/verify-otp` | Public (OTP rate limited) | `{ email, otp }` (6 digits) | `200 OK`, sets `ghoomi_reset_grant` cookie (`10m`), `400` invalid/expired, `429` if `attempts >= 5` |
| `POST` | `/api/v1/auth/password/reset` | `ghoomi_reset_grant` cookie | `{ newPassword }` | `200 OK`, clears `ghoomi_reset_grant`, creates `SECURITY` notification |
| `POST` | `/api/v1/auth/oauth/google/start` | Public | `{ intent }` | **CURRENT STUB:** `503` unless `GOOGLE_OAUTH_AUTHORIZATION_URL` is configured (`200 { authorizationUrl }`) |

### 1.3 Users (`/api/v1/users`)
| Method | Endpoint | Auth | Payload | Response & Status |
|---|---|---|---|---|
| `GET` | `/api/v1/users/profile` | Required | None | `200 OK` `{ success: true, user }` |
| `PUT` / `PATCH` | `/api/v1/users/profile` | Required | `{ name?, email?, phone?, preferences?: { preferredCity, travelStyle, emergencyContactName, emergencyContactPhone }, businessDetails? }` | `200 OK` `{ success: true, message, user }`. `409` if email/phone belongs to another user. |

### 1.4 Packages (`/api/v1/packages`)
| Method | Endpoint | Auth | Query | Response & Status |
|---|---|---|---|---|
| `GET` | `/api/v1/packages` | Public | `?category=holiday|hotel|restaurant|tour|transport` | `200 OK` `{ success: true, packages: [...] }` |

### 1.5 Bookings (`/api/v1/bookings`)
| Method | Endpoint | Auth | Payload / Params | Response & Status |
|---|---|---|---|---|
| `GET` | `/api/v1/bookings` | Required | None | `200 OK` `{ success: true, bookings: [...] }` (owner-filtered) |
| `GET` | `/api/v1/bookings/:id` | Required (Owner) | `:id` ObjectId | `200 OK` `{ success: true, booking }`, `403` cross-user, `404` invalid/missing |
| `POST` | `/api/v1/bookings` | Required | `{ packageId?, serviceName, serviceCategory, customerName?, customerEmail?, customerPhone?, travelDate, pickupLocation?, destination, travellerCount, passengers?, notes?, idempotencyKey? }` | `201 Created`, auto-generates `GHM-YYYYMMDD-XXXXXX` code, `409` on duplicate idempotencyKey or duplicate active booking |
| `PATCH` | `/api/v1/bookings/:id/cancel` | Required (Owner) | `:id` ObjectId | `200 OK` sets `status: 'CANCELLED'`, `403` cross-user |

### 1.6 Payments (`/api/v1/payments`)
| Method | Endpoint | Auth | Status |
|---|---|---|---|
| `GET` | `/api/v1/payments` | Required | `200 OK` `{ success: true, payments: [...] }` (owner-filtered) |
| `POST` | `/api/v1/payments` | Required | Intentionally returns `503` (payment gateway not yet integrated) |

### 1.7 Reviews, Contact & Notifications
| Method | Endpoint | Auth | Payload | Response & Status |
|---|---|---|---|---|
| `GET` | `/api/v1/reviews` | Public | None (returns latest 50) | `200 OK` `{ success: true, reviews: [{ id, authorName, destinationOrService, rating, title, comment, createdAt }] }` |
| `POST` | `/api/v1/reviews` | Required | `{ packageId?, destinationOrService, rating (1..5), title?, comment }` | `201 Created` `{ success: true, message, review }` |
| `POST` | `/api/v1/contact` | Optional Auth | `{ name, email, phone, subject?, message }` | `201 Created` `{ success: true, message, contactMessage }` |
| `GET` | `/api/v1/notifications` | Required | None (latest 30 for user) | `200 OK` `{ success: true, notifications: [...] }` |
| `PATCH` | `/api/v1/notifications/:id/read` | Required (Owner) | `:id` ObjectId | `200 OK` `{ success: true, notification }`, `404` if not found/not owner |

---

## 2. Java Endpoints Requiring Migration to Node.js (`backend/` on `integration/rehan-backend`)

### 2.1 Google OAuth2 Endpoints (To Migrate)
| Method | Java Endpoint | Proposed Node Endpoint | Behavior |
|---|---|---|---|
| `GET` | `/oauth2/authorization/google` | `GET /api/v1/auth/oauth/google` (+ `POST /api/v1/auth/oauth/google/start`) | Redirects to Google OAuth2 consent with CSRF `state` cookie |
| `GET` | `/login/oauth2/code/google` | `GET /api/v1/auth/oauth/google/callback` | Validates state, exchanges code, creates/links `USER` (never overwrites password hash), sets `ghoomi_session`, redirects `/login?oauth=success|error` |

### 2.2 Destination, Food & Activity Catalog (`IMP-04` — To Migrate)
| Method | Java Endpoint | Node Target Endpoint | Query / Params | Response Contract |
|---|---|---|---|---|
| `GET` | `/api/v1/destinations` | `/api/v1/destinations` | `?query=` | Active destinations sorted by name (`id, slug, name, stateRegion, countryCode, latitude, longitude, summary, contentSource, imageLicenseRef, active`) |
| `GET` | `/api/v1/destinations/{slug}` | `/api/v1/destinations/:slug` | `:slug` | Single destination or `404` |
| `GET` | `/api/v1/destinations/{id}/places` | `/api/v1/destinations/:id/places` | `?category=ATTRACTION|RESTAURANT|ACTIVITY|OTHER` | Places for destination filtered by category |
| `GET` | `/api/v1/places` | `/api/v1/places` | `?destinationId=&category=&query=` | Global filtered list of places (`estimatedCostMinor`, `currency`, `sourceName`, `sourceUrl`, `infoVerifiedAt`, `openingHours`) |
| `GET` | `/api/v1/places/{id}` | `/api/v1/places/:id` | `:id` | Single place detail or `404` |

### 2.3 Trips, Preferences & Itinerary Days/Items (`IMP-03` + `IMP-04` — To Migrate)
All Trip endpoints require authentication and enforce **strict owner isolation** (`404` when trip does not exist or belongs to another user).

| Method | Endpoint | Payload / Query | Behavior |
|---|---|---|---|
| `POST` | `/api/v1/trips` | `{ title, originLabel, destinationLabel, destinationId?, startDate, endDate, timezone?, travelerCount (1..50), planMode?, targetBudgetMinor?, currency?, ownVehicle?, alreadyHaveStay?, preferences? }` | Validates `startDate <= endDate` and duration `<= 60` days; scaffolds `ItineraryDay` records (`Day 1..N`); returns `201` with `days` |
| `GET` | `/api/v1/trips` | `?status=DRAFT|PLANNED|ACTIVE|COMPLETED|CANCELLED` | Lists owner's trips sorted by `updatedAt` desc |
| `GET` | `/api/v1/trips/:id` | `:id` | Returns trip + ordered `days` |
| `PATCH` / `PUT` | `/api/v1/trips/:id` | `{ version?, title?, originLabel?, destinationLabel?, startDate?, endDate?, travelerCount?, planMode?, targetBudgetMinor?, ownVehicle?, alreadyHaveStay?, preferences?, status? }` | Enforces optimistic lock (`409` on version mismatch); rebuilds `days` if dates changed |
| `GET` / `PUT` | `/api/v1/trips/:id/preferences` | `{ planMode?, targetBudgetMinor?, ownVehicle?, alreadyHaveStay?, preferences? }` | Updates trip planning mode & preferences |
| `DELETE` | `/api/v1/trips/:id` | `:id` | Deletes trip, its `ItineraryDay`s, and its `ItineraryItem`s |
| `POST` | `/api/v1/trips/:tripId/days/:dayId/items` | `{ placeId?, category?, title?, plannedStart?, plannedEnd?, notes?, estimateMinor?, currency? }` | Auto-computes sequential `itemOrder`; links optional `Place`; returns `201` |
| `GET` | `/api/v1/trips/:tripId/days/:dayId/items` | `:tripId`, `:dayId` | Ordered itinerary items for day |
| `DELETE` | `/api/v1/trips/:tripId/days/:dayId/items/:itemId` | `:tripId`, `:dayId`, `:itemId` | Deletes item from day |

---

## 3. Contract Mismatches to Resolve During Consolidation

1. **Response Envelope Key (`data` vs named keys):**
   - Java used `{ success: true, message, data: <T> }`.
   - Satyam's Node backend + `ghoomi-api.ts` + `c32f8da` `auth-api.ts` use `{ success: true, message, user | bookings | booking | packages | reviews | review | notifications }`.
   - **Recommendation:** Preserve Satyam's top-level named keys on existing Node routes so `ghoomi-api.ts` and `c32f8da` tests keep passing untouched, and document consistent keys (`destination`, `destinations`, `place`, `places`, `trip`, `trips`, `item`, `items`) for migrated endpoints.
2. **Error Status on Cross-User Access (`403` vs `404`):**
   - Node `bookingRoutes.js` returns `403` when reading another user's `Booking`; Java `TripService.java` returns `404` (per `trd.md` resource-masking guidance to prevent UUID/ObjectId enumeration). Standardize resource-masking `404` for private `trips` and consider aligning `bookings` carefully without breaking existing Satyam tests (`api.test.js` test #15 explicitly asserts `403` on cross-user booking read!).
