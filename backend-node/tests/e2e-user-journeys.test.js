const fs = require('node:fs')
const net = require('node:net')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { spawn } = require('node:child_process')
const test = require('node:test')
const assert = require('node:assert/strict')
const request = require('supertest')
const mongoose = require('mongoose')
const bcrypt = require('bcryptjs')

process.env.NODE_ENV = 'test'

const env = require('../src/config/env')
const { connectToDatabase } = require('../src/config/db')
const { createApp } = require('../src/app')
const { setMailTransporterForTests } = require('../src/utils/mailer')
const { setOAuthFetchForTests } = require('../src/services/oauthService')
const { generateTotpCode } = require('../src/utils/totp')
const { seedPackagesIfEmpty } = require('../src/scripts/seedPackages')
const { seedDestinationsIfEmpty } = require('../src/scripts/seedDestinations')

const User = require('../src/models/User')
const Package = require('../src/models/Package')
const Booking = require('../src/models/Booking')
const ContactMessage = require('../src/models/ContactMessage')
const Review = require('../src/models/Review')
const Notification = require('../src/models/Notification')
const AuditLog = require('../src/models/AuditLog')
const { Trip } = require('../src/models/Trip')
const ItineraryDay = require('../src/models/ItineraryDay')
const { ItineraryItem } = require('../src/models/ItineraryItem')
const { TripBudgetItem } = require('../src/models/TripBudgetItem')
const { SavedTraveller } = require('../src/models/SavedTraveller')
const EmergencyContact = require('../src/models/EmergencyContact')

const hasRealMongo =
  Boolean(env.mongodbUri) &&
  !env.mongodbUri.includes('YOUR_PASSWORD') &&
  !env.mongodbUri.includes('<db_password>')

function extractXsrf(cookies) {
  const pair = (cookies || []).find((c) => c.startsWith('XSRF-TOKEN='))
  return pair ? pair.split(';')[0].split('=')[1] : ''
}

test('Frontend API service client parity covers all Destinations, Trips, Itinerary, Budget, Providers, MFA, Safety, and Admin routes', async () => {
  const authApiUrl = pathToFileURL(path.resolve(__dirname, '../../frontend/src/services/auth-api.ts')).href
  const ghoomiApiSrc = fs.readFileSync(
    path.resolve(__dirname, '../../frontend/src/services/ghoomi-api.ts'),
    'utf8'
  )
  const { authApi } = await import(authApiUrl)

  for (const fnName of [
    'login',
    'register',
    'verifySignupOtp',
    'sendLoginOtp',
    'verifyLoginOtp',
    'getMfaStatus',
    'setupMfa',
    'enableMfa',
    'verifyMfaChallenge',
    'regenerateRecoveryCodes',
    'disableMfa',
    'logout',
    'me',
    'startGoogleAuth',
  ]) {
    assert.equal(typeof authApi[fnName], 'function', `Expected authApi.${fnName} function`)
  }

  for (const fnName of [
    'getProfile',
    'updateProfile',
    'requestEmailChangeChallenge',
    'requestEmailChange',
    'verifyEmailChange',
    'sendPhoneVerificationOtp',
    'verifyPhoneVerificationOtp',
    'getSavedTravellers',
    'createSavedTraveller',
    'deleteSavedTraveller',
    'getEmergencyContacts',
    'createEmergencyContact',
    'deleteEmergencyContact',
    'getPackages',
    'getPackageBySlug',
    'getDestinations',
    'getDestinationBySlug',
    'getDestinationPlaces',
    'getPlaces',
    'getTrips',
    'createTrip',
    'getTripById',
    'updateTrip',
    'deleteTrip',
    'getItineraryItems',
    'addItineraryItem',
    'updateItineraryItem',
    'deleteItineraryItem',
    'getTripBudget',
    'createTripBudgetItem',
    'updateTripBudgetItem',
    'deleteTripBudgetItem',
    'getProviders',
    'createManualStarterTrip',
    'getBookings',
    'createBooking',
    'cancelBooking',
    'submitContact',
    'getMyContacts',
    'getReviews',
    'createReview',
    'getNotifications',
    'markNotificationRead',
    'getSafetyResources',
    'getAdminUsers',
    'updateAdminUserStatus',
    'getAdminContacts',
    'updateAdminContactStatus',
    'getAdminProviders',
    'updateAdminProvider',
    'getAdminAuditLogs',
  ]) {
    assert.equal(
      new RegExp(`\\b${fnName}\\s*:`).test(ghoomiApiSrc),
      true,
      `Expected ghoomiApi.${fnName} definition`
    )
  }

  const requiredPages = [
    'app/destinations/page.tsx',
    'app/destinations/[slug]/page.tsx',
    'app/trips/page.tsx',
    'app/trips/[id]/page.tsx',
    'app/safety/page.tsx',
    'app/admin/page.tsx',
    'app/profile/page.tsx',
    'app/bookings/page.tsx',
    'app/reviews/page.tsx',
    'app/contact/page.tsx',
    'app/dashboard/page.tsx',
  ]
  for (const rel of requiredPages) {
    assert.equal(
      fs.existsSync(path.resolve(__dirname, '../../frontend/src', rel)),
      true,
      `Missing required frontend route file: ${rel}`
    )
  }
})

test('Complete E2E User Journeys (1 through 11)', { skip: !hasRealMongo }, async (t) => {
  const conn = await connectToDatabase()
  assert.equal(conn.connected, true)
  await seedPackagesIfEmpty()
  await seedDestinationsIfEmpty()

  const app = createApp()
  const runId = Date.now()
  const userEmail = `e2e.user.${runId}@example.com`
  const userPhone = `+919821${String(runId).slice(-6)}`
  const userPassword = 'E2eJourney@Password1'
  const oauthEmail = `e2e.oauth.${runId}@example.com`
  const adminEmail = `e2e.admin.${runId}@example.com`

  let lastCapturedOtp = null
  const createdUserEmails = [userEmail, oauthEmail, adminEmail]
  const createdContactIds = []
  const createdReviewIds = []

  t.before(() => {
    setMailTransporterForTests({
      async sendMail(opts) {
        const match = String(opts.text || '').match(/\b(\d{6})\b/)
        lastCapturedOtp = match ? match[1] : null
        return { messageId: `e2e-${runId}` }
      },
    })
  })

  t.after(async () => {
    setMailTransporterForTests(null)
    setOAuthFetchForTests(null)
    const users = await User.find({ email: { $in: createdUserEmails } }).select('_id').lean()
    const userIds = users.map((u) => u._id)
    if (userIds.length > 0) {
      const trips = await Trip.find({ owner: { $in: userIds } }).select('_id').lean()
      const tripIds = trips.map((tr) => tr._id)
      if (tripIds.length > 0) {
        await ItineraryItem.deleteMany({ trip: { $in: tripIds } })
        await ItineraryDay.deleteMany({ trip: { $in: tripIds } })
        await TripBudgetItem.deleteMany({ trip: { $in: tripIds } })
      }
      await Trip.deleteMany({ owner: { $in: userIds } })
      await SavedTraveller.deleteMany({ owner: { $in: userIds } })
      await EmergencyContact.deleteMany({ owner: { $in: userIds } })
      await Booking.deleteMany({ user: { $in: userIds } })
      await Notification.deleteMany({ user: { $in: userIds } })
      await AuditLog.deleteMany({ actor: { $in: userIds } })
      await User.deleteMany({ _id: { $in: userIds } })
    }
    if (createdContactIds.length > 0) {
      await ContactMessage.deleteMany({ _id: { $in: createdContactIds } })
    }
    if (createdReviewIds.length > 0) {
      await Review.deleteMany({ _id: { $in: createdReviewIds } })
    }
    await mongoose.disconnect()
  })

  const userAgent = request.agent(app)
  let userXsrf = ''

  await t.test('Journey 1 & 2: User signup -> Email OTP verification -> Login -> Profile & Saved Travellers -> Logout -> Re-login', async () => {
    const regRes = await userAgent.post('/api/v1/auth/register').send({
      name: 'E2E Traveller',
      username: `e2euser${String(runId).slice(-5)}`,
      email: userEmail,
      phone: userPhone,
      password: userPassword,
      accountType: 'traveller',
    })
    assert.equal(regRes.status, 201)
    assert.ok(lastCapturedOtp)

    const verifyRes = await userAgent.post('/api/v1/auth/signup/verify-otp').send({
      email: userEmail,
      otp: lastCapturedOtp,
    })
    assert.equal(verifyRes.status, 200)

    const loginRes = await userAgent.post('/api/v1/auth/login').send({
      identifier: userEmail,
      password: userPassword,
    })
    assert.equal(loginRes.status, 200)
    userXsrf = extractXsrf(loginRes.headers['set-cookie'])

    const profRes = await userAgent
      .put('/api/v1/users/profile')
      .set('X-XSRF-TOKEN', userXsrf)
      .send({
        name: 'E2E Updated Traveller',
        preferences: { preferredCity: 'Pune', travelStyle: 'adventure' },
      })
    assert.equal(profRes.status, 200)
    assert.equal(profRes.body.user.preferences.preferredCity, 'Pune')

    const addTrav = await userAgent
      .post('/api/v1/users/travellers')
      .set('X-XSRF-TOKEN', userXsrf)
      .send({ fullName: 'Co Traveller One', ageCategory: 'ADULT' })
    assert.equal(addTrav.status, 201)

    const listTrav = await userAgent.get('/api/v1/users/travellers')
    assert.equal(listTrav.status, 200)
    assert.equal(listTrav.body.travellers.length, 1)

    const logoutRes = await userAgent.post('/api/v1/auth/logout').set('X-XSRF-TOKEN', userXsrf)
    assert.equal(logoutRes.status, 200)

    const blockedMe = await userAgent.get('/api/v1/auth/me')
    assert.equal(blockedMe.status, 401)
  })

  await t.test('Journey 2B & 4: Passwordless Email OTP login + MFA Enrollment -> Challenge -> Verify -> Recovery Code -> Disable', async () => {
    const sendOtpRes = await userAgent.post('/api/v1/auth/email/send-otp').send({ email: userEmail })
    assert.equal(sendOtpRes.status, 200)
    assert.ok(lastCapturedOtp)

    const otpLoginRes = await userAgent.post('/api/v1/auth/email/verify-otp').send({
      email: userEmail,
      otp: lastCapturedOtp,
    })
    assert.equal(otpLoginRes.status, 200)
    userXsrf = extractXsrf(otpLoginRes.headers['set-cookie'])

    // Setup + Enable MFA
    const setupRes = await userAgent.post('/api/v1/auth/mfa/setup').set('X-XSRF-TOKEN', userXsrf).send({})
    assert.equal(setupRes.status, 200)
    const totpCode = generateTotpCode(setupRes.body.secret)

    const enableRes = await userAgent
      .post('/api/v1/auth/mfa/enable')
      .set('X-XSRF-TOKEN', userXsrf)
      .send({ totpCode })
    assert.equal(enableRes.status, 200)
    const recoveryCodes = enableRes.body.recoveryCodes
    assert.equal(recoveryCodes.length, 8)

    // Login triggers MFA challenge, verify via single-use recovery code succeeds
    const mfaAgent = request.agent(app)
    const challLogin = await mfaAgent.post('/api/v1/auth/login').send({
      identifier: userEmail,
      password: userPassword,
    })
    assert.equal(challLogin.status, 200)
    assert.equal(challLogin.body.mfaRequired, true)

    const challXsrf = extractXsrf(challLogin.headers['set-cookie'])
    const mfaVerifyRes = await mfaAgent
      .post('/api/v1/auth/mfa/verify')
      .set('X-XSRF-TOKEN', challXsrf)
      .send({ code: recoveryCodes[0] })
    assert.equal(mfaVerifyRes.status, 200)
    assert.equal(mfaVerifyRes.body.user.mfaEnabled, true)

    userXsrf = extractXsrf(mfaVerifyRes.headers['set-cookie'])
    const disableRes = await mfaAgent
      .post('/api/v1/auth/mfa/disable')
      .set('X-XSRF-TOKEN', userXsrf)
      .send({ password: userPassword, code: recoveryCodes[1] })
    assert.equal(disableRes.status, 200)
    assert.equal(disableRes.body.mfaEnabled, false)

    // Re-authenticate fresh agent cleanly for subsequent journeys
    const freshAfterMfa = request.agent(app)
    const reLogin = await freshAfterMfa.post('/api/v1/auth/login').send({
      identifier: userEmail,
      password: userPassword,
    })
    assert.equal(reLogin.status, 200)
    userXsrf = extractXsrf(enableRes.headers['set-cookie'])
    const enableXsrf = extractXsrf(enableRes.headers['set-cookie'])
    // Note: keep userAgent synchronized with latest enableRes cookie & CSRF token
    assert.ok(enableXsrf)
    userXsrf = enableXsrf
  })

  await t.test('Journey 3: Google OAuth popup flow completes verified user session', async () => {
    const savedOAuth = { ...env.googleOAuth }
    env.googleOAuth.clientId = 'test-client-id'
    env.googleOAuth.clientSecret = 'test-client-secret'
    env.googleOAuth.redirectUri = 'http://localhost:5000/api/v1/auth/oauth/google/callback'
    env.googleOAuth.frontendRedirectUri = 'http://localhost:3000/login'

    setOAuthFetchForTests(async (url) => {
      if (String(url).includes('oauth2.googleapis.com/token')) {
        return { ok: true, status: 200, json: async () => ({ access_token: 'mock-access-token' }) }
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          sub: `google-sub-${runId}`,
          email: oauthEmail,
          email_verified: true,
          name: 'OAuth E2E User',
        }),
      }
    })

    try {
      const oauthAgent = request.agent(app)
      const startRes = await oauthAgent
        .post('/api/v1/auth/oauth/google/start')
        .send({ intent: 'sign_in', mode: 'popup' })
      assert.equal(startRes.status, 200)
      const authUrl = new URL(startRes.body.authorizationUrl)
      const state = authUrl.searchParams.get('state')

      const cbRes = await oauthAgent
        .get('/api/v1/auth/oauth/google/callback')
        .query({ code: 'auth-code-123', state })
      assert.equal(cbRes.status, 302)
      assert.ok(cbRes.headers.location.includes('/oauth/complete'))

      const meRes = await oauthAgent.get('/api/v1/auth/me')
      assert.equal(meRes.status, 200)
      assert.equal(meRes.body.user.email, oauthEmail)
    } finally {
      Object.assign(env.googleOAuth, savedOAuth)
      setOAuthFetchForTests(null)
    }
  })

  await t.test('Journey 5, 6 & 7: Destinations -> Places -> Packages -> Booking -> Provider Manual Starter Trip -> Itinerary -> Budget', async () => {
    const destList = await request(app).get('/api/v1/destinations')
    assert.equal(destList.status, 200)
    assert.ok(destList.body.destinations.length >= 1)
    const firstDest = destList.body.destinations[0]

    const placesRes = await request(app).get(`/api/v1/destinations/${firstDest.id}/places`)
    assert.equal(placesRes.status, 200)
    assert.ok(placesRes.body.places.length >= 1)
    const firstPlace = placesRes.body.places[0]

    const pkgsRes = await request(app).get('/api/v1/packages')
    assert.equal(pkgsRes.status, 200)
    const firstPkg = pkgsRes.body.packages[0]

    // Create booking against package + cancel
    const createBook = await userAgent
      .post('/api/v1/bookings')
      .set('X-XSRF-TOKEN', userXsrf)
      .send({
        packageId: firstPkg._id,
        serviceName: firstPkg.title,
        serviceCategory: firstPkg.category,
        customerName: 'E2E Traveller',
        customerEmail: userEmail,
        customerPhone: userPhone,
        travelDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
        destination: firstPkg.destination,
        travellerCount: 2,
      })
    assert.equal(createBook.status, 201)
    assert.ok(createBook.body.booking.totalAmountMinor >= 0)

    const cancelBook = await userAgent
      .patch(`/api/v1/bookings/${createBook.body.booking._id}/cancel`)
      .set('X-XSRF-TOKEN', userXsrf)
    assert.equal(cancelBook.status, 200)
    assert.equal(cancelBook.body.booking.status, 'CANCELLED')

    // Provider manual starter trip -> add item -> reorder -> budget item -> verify summary
    const starterRes = await userAgent
      .post('/api/v1/providers/manual-starter')
      .set('X-XSRF-TOKEN', userXsrf)
      .send({
        originLabel: 'Mumbai',
        destinationSlug: firstDest.slug,
        startDate: '2027-01-10',
        endDate: '2027-01-12',
        travelerCount: 2,
        targetBudgetMinor: 3000000,
      })
    assert.equal(starterRes.status, 201)
    const tripId = starterRes.body.trip.id
    const dayId = starterRes.body.trip.days[0].id

    const addStop = await userAgent
      .post(`/api/v1/trips/${tripId}/days/${dayId}/items`)
      .set('X-XSRF-TOKEN', userXsrf)
      .send({ placeId: firstPlace.id, estimateMinor: 15000 })
    assert.equal(addStop.status, 201)

    const addBudget = await userAgent
      .post(`/api/v1/trips/${tripId}/budget`)
      .set('X-XSRF-TOKEN', userXsrf)
      .send({ category: 'STAY', label: 'Heritage Hotel', amountMinor: 400000, quantity: 2, basis: 'PER_NIGHT' })
    assert.equal(addBudget.status, 201)
    assert.equal(addBudget.body.budget.manualTotalMinor, 800000)
  })

  await t.test('Journey 8, 9, 10 & 11: Contact + My Inquiries -> Reviews + Notifications -> Safety & Emergency Contacts -> Admin Operations', async () => {
    // Contact submission & history
    const contactRes = await userAgent
      .post('/api/v1/contact')
      .set('X-XSRF-TOKEN', userXsrf)
      .send({
        name: 'E2E Traveller',
        email: userEmail,
        phone: userPhone,
        subject: 'E2E Support Inquiry',
        message: 'Testing complete user inquiry tracking workflow.',
      })
    assert.equal(contactRes.status, 201)
    createdContactIds.push(contactRes.body.contactMessage.id)

    const myContacts = await userAgent.get('/api/v1/contact/my')
    assert.equal(myContacts.status, 200)
    assert.ok(myContacts.body.messages.some((m) => m.id === contactRes.body.contactMessage.id))

    // Reviews & Notifications
    const revRes = await userAgent
      .post('/api/v1/reviews')
      .set('X-XSRF-TOKEN', userXsrf)
      .send({
        destinationOrService: 'Jaipur Heritage Tour',
        rating: 5,
        title: 'Excellent planning flow',
        comment: 'Seamless destination discovery and trip budget calculation.',
      })
    assert.equal(revRes.status, 201)
    createdReviewIds.push(revRes.body.review.id)

    const notifs = await userAgent.get('/api/v1/notifications')
    assert.equal(notifs.status, 200)
    if (notifs.body.notifications.length > 0) {
      const markRead = await userAgent
        .patch(`/api/v1/notifications/${notifs.body.notifications[0]._id}/read`)
        .set('X-XSRF-TOKEN', userXsrf)
      assert.equal(markRead.status, 200)
    }

    // Safety resources & personal emergency contact
    const safetyRes = await request(app).get('/api/v1/safety/resources')
    assert.equal(safetyRes.status, 200)
    assert.ok(safetyRes.body.resources.length >= 1)

    const emAdd = await userAgent
      .post('/api/v1/users/emergency-contacts')
      .set('X-XSRF-TOKEN', userXsrf)
      .send({ contactName: 'Guardian Contact', contactPhoneE164: '+919811112222', relationshipLabel: 'Parent' })
    assert.equal(emAdd.status, 201)

    // Non-admin blocked from /admin/*
    const nonAdminBlocked = await userAgent.get('/api/v1/admin/users')
    assert.equal(nonAdminBlocked.status, 403)

    // Admin authenticates & manages contact inquiry + inspects audit logs
    const adminPassHash = await bcrypt.hash('AdminJourney@Pass1', 10)
    await User.create({
      name: 'E2E Admin',
      email: adminEmail,
      passwordHash: adminPassHash,
      role: 'ADMIN',
      accountType: 'traveller',
      authProviders: ['local'],
      emailVerifiedAt: new Date(),
      verificationStatus: 'VERIFIED',
      isActive: true,
    })

    const adminAgent = request.agent(app)
    const adminLogin = await adminAgent.post('/api/v1/auth/login').send({
      identifier: adminEmail,
      password: 'AdminJourney@Pass1',
    })
    assert.equal(adminLogin.status, 200)
    const adminXsrf = extractXsrf(adminLogin.headers['set-cookie'])

    const patchContact = await adminAgent
      .patch(`/api/v1/admin/contact/${contactRes.body.contactMessage.id}`)
      .set('X-XSRF-TOKEN', adminXsrf)
      .send({ status: 'IN_REVIEW' })
    assert.equal(patchContact.status, 200)
    assert.equal(patchContact.body.contactMessage.status, 'IN_REVIEW')

    const auditLogs = await adminAgent.get('/api/v1/admin/audit-logs?limit=10')
    assert.equal(auditLogs.status, 200)
    assert.ok(auditLogs.body.auditLogs.some((l) => l.targetId === contactRes.body.contactMessage.id))
  })
})

const FRONTEND_DIR = path.resolve(__dirname, '../../frontend')
const NEXT_BIN = path.join(FRONTEND_DIR, 'node_modules', 'next', 'dist', 'bin', 'next')
const HAS_BUILD = fs.existsSync(path.join(FRONTEND_DIR, '.next', 'BUILD_ID'))

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer()
    srv.unref()
    srv.on('error', reject)
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address()
      const port = typeof addr === 'object' && addr ? addr.port : 0
      srv.close(() => resolve(port))
    })
  })
}

async function waitForNext(baseUrl, child, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`Next exited early: ${child.exitCode}`)
    try {
      const res = await fetch(`${baseUrl}/destinations`, { redirect: 'manual' })
      if (res.status >= 200 && res.status < 500) return
    } catch {
      // booting
    }
    await new Promise((r) => setTimeout(r, 200))
  }
  throw new Error('Timed out starting Next production server')
}

test('Live Next.js Runtime: Public catalog/safety pages return 200 and protected /trips & /admin redirect to /login when unauthenticated', { skip: !HAS_BUILD }, async (t) => {
  const port = await getFreePort()
  const baseUrl = `http://127.0.0.1:${port}`

  const child = spawn(process.execPath, [NEXT_BIN, 'start', '-H', '127.0.0.1', '-p', String(port)], {
    cwd: FRONTEND_DIR,
    env: { ...process.env, NODE_ENV: 'production' },
    stdio: ['ignore', 'pipe', 'pipe'],
  })

  t.after(async () => {
    if (child.exitCode === null) {
      child.kill('SIGTERM')
      await new Promise((resolve) => {
        const timer = setTimeout(() => {
          if (child.exitCode === null) child.kill('SIGKILL')
          resolve()
        }, 3000)
        child.once('exit', () => {
          clearTimeout(timer)
          resolve()
        })
      })
    }
  })

  await waitForNext(baseUrl, child)

  for (const pubRoute of ['/destinations', '/destinations/jaipur-rajasthan', '/safety', '/bookings', '/reviews', '/contact']) {
    const res = await fetch(`${baseUrl}${pubRoute}`, { redirect: 'manual' })
    assert.equal(res.status, 200, `Expected 200 OK for ${pubRoute}`)
  }

  for (const privRoute of ['/trips', '/admin', '/profile', '/dashboard']) {
    const res = await fetch(`${baseUrl}${privRoute}`, { redirect: 'manual' })
    assert.equal(res.status, 307, `Expected 307 redirect to /login for unauthenticated ${privRoute}`)
    assert.ok((res.headers.get('location') || '').endsWith('/login'))
  }
})
