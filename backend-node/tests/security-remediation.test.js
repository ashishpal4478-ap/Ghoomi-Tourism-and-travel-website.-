const fs = require('fs')
const path = require('path')
const test = require('node:test')
const assert = require('node:assert/strict')
const request = require('supertest')
const mongoose = require('mongoose')
const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')

process.env.NODE_ENV = 'test'

const env = require('../src/config/env')
const { connectToDatabase } = require('../src/config/db')
const { createApp } = require('../src/app')
const { verifySessionJwt, verifyResetGrantToken } = require('../src/middleware/auth')
const { createRateLimiters } = require('../src/middleware/rateLimiters')
const { fetchGoogleUserInfo, processGoogleOAuthUser, setOAuthFetchForTests } = require('../src/services/oauthService')
const { setMailTransporterForTests } = require('../src/utils/mailer')
const { setSmsSenderForTests } = require('../src/utils/smsProvider')
const User = require('../src/models/User')
const Package = require('../src/models/Package')
const Booking = require('../src/models/Booking')
const Notification = require('../src/models/Notification')
const AuditLog = require('../src/models/AuditLog')
const { Trip } = require('../src/models/Trip')
const ItineraryDay = require('../src/models/ItineraryDay')

const hasRealMongo =
  Boolean(env.mongodbUri) &&
  !env.mongodbUri.includes('YOUR_PASSWORD') &&
  !env.mongodbUri.includes('<db_password>')

function extractXsrf(cookies) {
  const pair = (cookies || []).find((c) => c.startsWith('XSRF-TOKEN='))
  return pair ? pair.split(';')[0].split('=')[1] : ''
}

test('SEC-012 & SEC-014 & SEC-015: Behavioral OAuth redirect allowlist, auth storage cleanup, JWT HS256 pinning, and adminLimiter', async () => {
  const { pathToFileURL } = require('node:url')
  const envExampleSrc = fs.readFileSync(path.resolve(__dirname, '../.env.example'), 'utf8')
  assert.equal(envExampleSrc.includes('94jveet'), false)

  // SEC-012: Genuine behavioral execution of frontend/src/services/auth-api.ts
  const authApiUrl = pathToFileURL(path.resolve(__dirname, '../../frontend/src/services/auth-api.ts')).href
  const { authApi, AuthApiError, clearTransientAuthStorage } = await import(authApiUrl)

  const store = new Map()
  const assignedUrls = []
  const fetchCalls = []
  let cookieJar = ''

  const savedGlobals = {
    window: globalThis.window,
    document: globalThis.document,
    sessionStorage: globalThis.sessionStorage,
    fetch: globalThis.fetch,
  }

  try {
    const mockStorage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    }
    globalThis.sessionStorage = mockStorage
    globalThis.document = {
      get cookie() {
        return cookieJar
      },
    }
    globalThis.window = {
      location: {
        assign: (u) => assignedUrls.push(u),
      },
    }

    let nextAuthUrl = 'https://accounts.google.com/o/oauth2/v2/auth?client_id=abc&state=xyz'
    globalThis.fetch = async (url, init = {}) => {
      fetchCalls.push({ url, method: init.method || 'GET', headers: init.headers || {} })
      if (String(url).endsWith('/auth/csrf')) {
        cookieJar = 'XSRF-TOKEN=unit-csrf-123'
        return { ok: true, status: 200, async json() { return { success: true } } }
      }
      if (String(url).endsWith('/auth/oauth/google/start')) {
        return { ok: true, status: 200, async json() { return { success: true, authorizationUrl: nextAuthUrl } } }
      }
      if (String(url).endsWith('/auth/login')) {
        return { ok: true, status: 200, async json() { return { success: true, user: { id: 'u1', role: 'USER' } } } }
      }
      if (String(url).endsWith('/auth/logout')) {
        return { ok: true, status: 200, async json() { return { success: true } } }
      }
      return { ok: false, status: 404, async json() { return { success: false } } }
    }

    // 1. Allowed Google OAuth origin triggers window.location.assign & CSRF init
    await authApi.startGoogleAuth()
    assert.equal(assignedUrls.length, 1)
    assert.equal(assignedUrls[0], nextAuthUrl)
    assert.ok(fetchCalls.some((c) => c.url.endsWith('/auth/csrf')))
    const startCall = fetchCalls.find((c) => c.url.endsWith('/auth/oauth/google/start'))
    assert.equal(startCall.headers['X-XSRF-TOKEN'], 'unit-csrf-123')

    // 2. Allowed dev localhost OAuth URL
    nextAuthUrl = 'http://localhost:5000/mock-oauth'
    const returnedLocal = await authApi.startGoogleAuth({ redirect: false })
    assert.equal(returnedLocal, 'http://localhost:5000/mock-oauth')

    // 3. Disallowed origins/schemes/lookalike subdomains are strictly rejected without navigating
    for (const badUrl of [
      'https://evil.example/oauth',
      'https://accounts.google.com.evil.com/o/oauth2/v2/auth',
      'http://127.0.0.1:5000/oauth',
      'javascript:alert(1)',
    ]) {
      nextAuthUrl = badUrl
      const beforeAssignCount = assignedUrls.length
      await assert.rejects(
        () => authApi.startGoogleAuth(),
        (err) => err instanceof AuthApiError && err.message.includes('unsafe URL')
      )
      assert.equal(assignedUrls.length, beforeAssignCount)
    }

    // 4. Transient auth sessionStorage keys are cleared on login and logout
    mockStorage.setItem('ghoomi-signup-email', 'alice@example.com')
    mockStorage.setItem('ghoomi-signup-resend-until', '9999999')
    mockStorage.setItem('ghoomi-reset-email', 'alice@example.com')
    await authApi.login({ identifier: 'alice@example.com', password: 'Password@1', rememberMe: false })
    assert.equal(mockStorage.getItem('ghoomi-signup-email'), null)
    assert.equal(mockStorage.getItem('ghoomi-signup-resend-until'), null)
    assert.equal(mockStorage.getItem('ghoomi-reset-email'), null)

    mockStorage.setItem('ghoomi-reset-email', 'bob@example.com')
    await authApi.logout()
    assert.equal(mockStorage.getItem('ghoomi-reset-email'), null)

    mockStorage.setItem('ghoomi-signup-email', 'carol@example.com')
    clearTransientAuthStorage()
    assert.equal(mockStorage.getItem('ghoomi-signup-email'), null)
  } finally {
    globalThis.window = savedGlobals.window
    globalThis.document = savedGlobals.document
    globalThis.sessionStorage = savedGlobals.sessionStorage
    globalThis.fetch = savedGlobals.fetch
  }

  // SEC-014: Reject unsigned (alg=none) and invalid tokens cleanly
  const unsignedToken = [
    Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url'),
    Buffer.from(JSON.stringify({ sub: '123', type: 'session', role: 'ADMIN' })).toString('base64url'),
    '',
  ].join('.')
  assert.throws(() => verifySessionJwt(unsignedToken))
  assert.throws(() => verifyResetGrantToken(unsignedToken))

  // Valid HS256 session & reset tokens succeed
  const validSession = jwt.sign({ sub: 'u1', type: 'session', role: 'USER', tv: 0 }, env.jwtSecret, {
    algorithm: 'HS256',
    expiresIn: '5m',
  })
  assert.equal(verifySessionJwt(validSession).sub, 'u1')

  // SEC-009 adminLimiter unit enforcement
  const { adminLimiter } = createRateLimiters({ adminMax: 1 })
  const express = require('express')
  const mini = express()
  mini.get('/admin-test', adminLimiter, (_req, res) => res.status(200).json({ ok: true }))
  assert.equal((await request(mini).get('/admin-test')).status, 200)
  assert.equal((await request(mini).get('/admin-test')).status, 429)
})

test(
  'Security Remediation End-to-End Regression Suite (SEC-001 to SEC-014)',
  { skip: !hasRealMongo },
  async (t) => {
    const dbStatus = await connectToDatabase()
    if (!dbStatus.connected) {
      throw new Error(`MongoDB connection required: ${dbStatus.error}`)
    }

    const app = createApp()
    const stamp = Date.now()
    const userEmail = `remed.user.${stamp}@example.com`
    const newUserEmail = `remed.user.new.${stamp}@example.com`
    const adminEmail = `remed.admin.${stamp}@example.com`
    const peerAdminEmail = `remed.admin2.${stamp}@example.com`
    const userPhone = `+9186${String(stamp).slice(-8)}`
    const adminPhone = `+9185${String(stamp).slice(-8)}`
    const peerAdminPhone = `+9184${String(stamp).slice(-8)}`
    const password = 'RemedPass@2026!'
    const savedMobileFlag = env.mobileLoginEnabled

    const googleOnlyEmail = `remed.google.${stamp}@example.com`
    const googleOnlyNewEmail = `remed.google.new.${stamp}@example.com`
    let userDoc
    let googleUserDoc
    let adminDoc
    let peerAdminDoc
    let pkgDoc
    let userCookies
    let adminCookies
    let sentEmails = []

    t.before(async () => {
      const passwordHash = await bcrypt.hash(password, 10)
      ;[userDoc, googleUserDoc, adminDoc, peerAdminDoc] = await User.create([
        {
          name: 'Remediation User',
          email: userEmail,
          phone: userPhone,
          phoneVerified: false,
          passwordHash,
          accountType: 'traveller',
          role: 'USER',
          authProviders: ['local'],
          verificationStatus: 'VERIFIED',
          emailVerifiedAt: new Date(),
          isActive: true,
        },
        {
          name: 'Remediation Google User',
          email: googleOnlyEmail,
          passwordHash,
          accountType: 'traveller',
          role: 'USER',
          authProviders: ['google'],
          googleSub: `remed-gsub-${stamp}`,
          verificationStatus: 'VERIFIED',
          emailVerifiedAt: new Date(),
          isActive: true,
        },
        {
          name: 'Remediation Admin',
          email: adminEmail,
          phone: adminPhone,
          passwordHash,
          accountType: 'traveller',
          role: 'ADMIN',
          verificationStatus: 'VERIFIED',
          emailVerifiedAt: new Date(),
          isActive: true,
        },
        {
          name: 'Peer Admin',
          email: peerAdminEmail,
          phone: peerAdminPhone,
          passwordHash,
          accountType: 'traveller',
          role: 'ADMIN',
          verificationStatus: 'VERIFIED',
          emailVerifiedAt: new Date(),
          isActive: true,
        },
      ])

      pkgDoc = await Package.create({
        slug: `remed-pkg-${stamp}`,
        title: 'Authoritative Pricing Package',
        category: 'holiday',
        destination: 'Coorg',
        durationDays: 3,
        estimatedPriceInr: 15000,
        estimatedPriceMinor: 1500000,
        availabilityMode: 'PLANNING_ONLY',
        isActive: true,
      })

      setMailTransporterForTests({
        async sendMail(opts) {
          sentEmails.push(opts)
          return { messageId: `remed-mail-${sentEmails.length}` }
        },
      })

      const [resUser, resAdmin] = await Promise.all([
        request(app).post('/api/v1/auth/login').send({ email: userEmail, password }),
        request(app).post('/api/v1/auth/login').send({ email: adminEmail, password }),
      ])
      assert.equal(resUser.status, 200)
      assert.equal(resAdmin.status, 200)
      userCookies = resUser.headers['set-cookie'] || []
      adminCookies = resAdmin.headers['set-cookie'] || []
    })

    t.after(async () => {
      env.mobileLoginEnabled = savedMobileFlag
      setMailTransporterForTests(null)
      setSmsSenderForTests(null)
      setOAuthFetchForTests(null)
      const userIds = [userDoc?._id, googleUserDoc?._id, adminDoc?._id, peerAdminDoc?._id].filter(Boolean)
      const trips = await Trip.find({ owner: { $in: userIds } }).select('_id').lean()
      const tripIds = trips.map((tr) => tr._id)
      await Promise.all([
        Booking.deleteMany({ user: { $in: userIds } }),
        Notification.deleteMany({ user: { $in: userIds } }),
        AuditLog.deleteMany({ actor: { $in: userIds } }),
        ItineraryDay.deleteMany({ trip: { $in: tripIds } }),
        Trip.deleteMany({ _id: { $in: tripIds } }),
        User.deleteMany({ _id: { $in: userIds } }),
      ])
      if (pkgDoc) await Package.deleteOne({ _id: pkgDoc._id })
      await mongoose.disconnect()
    })

    await t.test('SEC-001: Session issues XSRF-TOKEN and cookie-auth mutations block missing/invalid CSRF tokens', async () => {
      assert.ok(userCookies.some((c) => c.startsWith('XSRF-TOKEN=')))
      const onlySessionCookie = userCookies.find((c) => c.startsWith('ghoomi_session=')).split(';')[0]

      // Omitting XSRF-TOKEN cookie & header while sending ghoomi_session MUST fail 403 (no bypass!)
      const bypassAttempt = await request(app)
        .put('/api/v1/users/profile')
        .set('Cookie', onlySessionCookie)
        .send({ name: 'Bypass Attempt' })
      assert.equal(bypassAttempt.status, 403)

      // Sending both cookies without X-XSRF-TOKEN header MUST fail 403
      const missingHeader = await request(app)
        .put('/api/v1/users/profile')
        .set('Cookie', userCookies)
        .send({ name: 'Missing Header' })
      assert.equal(missingHeader.status, 403)

      // Valid CSRF passes cleanly
      const validCsrf = await request(app)
        .put('/api/v1/users/profile')
        .set('Cookie', userCookies)
        .set('X-XSRF-TOKEN', extractXsrf(userCookies))
        .send({ name: 'Remediation User OK' })
      assert.equal(validCsrf.status, 200)
    })

    await t.test('SEC-002: Disabled mobile login blocks /auth/mobile/* while /users/phone/* verifies phone separately', async () => {
      env.mobileLoginEnabled = false
      let smsOtp = ''
      setSmsSenderForTests(async ({ otp }) => {
        smsOtp = otp
        return { provider: 'msg91', requestId: 'sec002-id' }
      })

      // Disabled feature cannot send login OTP or issue authenticated session
      assert.equal((await request(app).post('/api/v1/auth/mobile/send-otp').send({ phone: userPhone })).status, 403)
      const disabledVerify = await request(app)
        .post('/api/v1/auth/mobile/verify-otp')
        .send({ phone: userPhone, otp: '123456' })
      assert.equal(disabledVerify.status, 403)
      assert.equal(disabledVerify.headers['set-cookie'], undefined)

      // Authenticated user phone verification works independently without issuing login session cookies
      const phoneSend = await request(app)
        .post('/api/v1/users/phone/send-otp')
        .set('Cookie', userCookies)
        .set('X-XSRF-TOKEN', extractXsrf(userCookies))
        .send({})
      assert.equal(phoneSend.status, 200)
      assert.match(smsOtp, /^\d{6}$/)

      const phoneVerify = await request(app)
        .post('/api/v1/users/phone/verify-otp')
        .set('Cookie', userCookies)
        .set('X-XSRF-TOKEN', extractXsrf(userCookies))
        .send({ otp: smsOtp })
      assert.equal(phoneVerify.status, 200)
      assert.equal(phoneVerify.body.user.phoneVerified, true)
      assert.equal(phoneVerify.headers['set-cookie'], undefined)
    })

    await t.test('SEC-003: Direct unverified email change is blocked (403); step-up password + OTP updates email cleanly', async () => {
      const directAttempt = await request(app)
        .put('/api/v1/users/profile')
        .set('Cookie', userCookies)
        .set('X-XSRF-TOKEN', extractXsrf(userCookies))
        .send({ email: newUserEmail })
      assert.equal(directAttempt.status, 403)
      assert.equal(directAttempt.body.code, 'EMAIL_CHANGE_REQUIRES_VERIFICATION')

      const wrongPassReq = await request(app)
        .post('/api/v1/users/email/change-request')
        .set('Cookie', userCookies)
        .set('X-XSRF-TOKEN', extractXsrf(userCookies))
        .send({ newEmail: newUserEmail, currentPassword: 'WrongPassword@1' })
      assert.equal(wrongPassReq.status, 401)

      sentEmails = []
      const changeReq = await request(app)
        .post('/api/v1/users/email/change-request')
        .set('Cookie', userCookies)
        .set('X-XSRF-TOKEN', extractXsrf(userCookies))
        .send({ newEmail: newUserEmail, currentPassword: password })
      assert.equal(changeReq.status, 200)
      assert.equal(sentEmails.length, 1)
      assert.equal(sentEmails[0].to, newUserEmail)
      const otp = sentEmails[0].text.match(/\b(\d{6})\b/)[1]

      // Email remains unchanged until OTP is verified
      const beforeVerify = await User.findById(userDoc._id).lean()
      assert.equal(beforeVerify.email, userEmail)

      const verifyChange = await request(app)
        .post('/api/v1/users/email/change-verify')
        .set('Cookie', userCookies)
        .set('X-XSRF-TOKEN', extractXsrf(userCookies))
        .send({ otp })
      assert.equal(verifyChange.status, 200)
      assert.equal(verifyChange.body.user.email, newUserEmail)
      assert.equal(verifyChange.body.user.emailVerified, true)

      // Refresh userCookies after tokenVersion increment
      const oldMe = await request(app).get('/api/v1/auth/me').set('Cookie', userCookies)
      assert.equal(oldMe.status, 401)
      userCookies = verifyChange.headers['set-cookie'] || []

      // Anti-enumeration: requesting change to an already registered email returns generic 200 without emailing victim
      sentEmails = []
      const takenProbe = await request(app)
        .post('/api/v1/users/email/change-request')
        .set('Cookie', userCookies)
        .set('X-XSRF-TOKEN', extractXsrf(userCookies))
        .send({ newEmail: adminEmail, currentPassword: password })
      assert.equal(takenProbe.status, 200)
      assert.equal(takenProbe.body.message, changeReq.body.message)
      assert.equal(sentEmails.length, 0)
    })

    await t.test('SEC-003 (Google-Only): Requires fresh session + existing-email step-up OTP before updating email', async () => {
      const staleGoogleJwt = jwt.sign(
        {
          sub: googleUserDoc._id.toString(),
          role: 'USER',
          tv: 0,
          type: 'session',
          iat: Math.floor(Date.now() / 1000) - 10 * 60,
        },
        env.jwtSecret,
        { algorithm: 'HS256', expiresIn: '1d' }
      )
      const xsrfToken = extractXsrf(userCookies)

      // Stale session > 5m rejected on challenge & request
      const staleChallenge = await request(app)
        .post('/api/v1/users/email/change-challenge')
        .set('Cookie', [`ghoomi_session=${staleGoogleJwt}`, `XSRF-TOKEN=${xsrfToken}`])
        .set('X-XSRF-TOKEN', xsrfToken)
        .send({})
      assert.equal(staleChallenge.status, 401)
      assert.equal(staleChallenge.body.code, 'STEPUP_REAUTH_REQUIRED')

      const staleRequest = await request(app)
        .post('/api/v1/users/email/change-request')
        .set('Cookie', [`ghoomi_session=${staleGoogleJwt}`, `XSRF-TOKEN=${xsrfToken}`])
        .set('X-XSRF-TOKEN', xsrfToken)
        .send({ newEmail: googleOnlyNewEmail })
      assert.equal(staleRequest.status, 401)
      assert.equal(staleRequest.body.code, 'STEPUP_REAUTH_REQUIRED')

      // Fresh Google-only session without stepUpOtp MUST NOT bypass step-up
      const freshGoogleJwt = jwt.sign(
        {
          sub: googleUserDoc._id.toString(),
          role: 'USER',
          tv: 0,
          type: 'session',
          iat: Math.floor(Date.now() / 1000),
        },
        env.jwtSecret,
        { algorithm: 'HS256', expiresIn: '1d' }
      )
      const missingStepUp = await request(app)
        .post('/api/v1/users/email/change-request')
        .set('Cookie', [`ghoomi_session=${freshGoogleJwt}`, `XSRF-TOKEN=${xsrfToken}`])
        .set('X-XSRF-TOKEN', xsrfToken)
        .send({ newEmail: googleOnlyNewEmail })
      assert.equal(missingStepUp.status, 401)
      assert.equal(missingStepUp.body.code, 'STEPUP_OTP_REQUIRED')

      // Request step-up OTP sent to existing verified Google email
      sentEmails = []
      const challengeRes = await request(app)
        .post('/api/v1/users/email/change-challenge')
        .set('Cookie', [`ghoomi_session=${freshGoogleJwt}`, `XSRF-TOKEN=${xsrfToken}`])
        .set('X-XSRF-TOKEN', xsrfToken)
        .send({})
      assert.equal(challengeRes.status, 200)
      assert.equal(sentEmails.length, 1)
      assert.equal(sentEmails[0].to, googleOnlyEmail)
      const stepUpOtp = sentEmails[0].text.match(/\b(\d{6})\b/)[1]

      // Wrong stepUpOtp rejected
      const wrongStepUp = await request(app)
        .post('/api/v1/users/email/change-request')
        .set('Cookie', [`ghoomi_session=${freshGoogleJwt}`, `XSRF-TOKEN=${xsrfToken}`])
        .set('X-XSRF-TOKEN', xsrfToken)
        .send({ newEmail: googleOnlyNewEmail, stepUpOtp: stepUpOtp === '000000' ? '111111' : '000000' })
      assert.equal(wrongStepUp.status, 400)

      // Valid stepUpOtp triggers verification OTP to new email
      sentEmails = []
      const reqRes = await request(app)
        .post('/api/v1/users/email/change-request')
        .set('Cookie', [`ghoomi_session=${freshGoogleJwt}`, `XSRF-TOKEN=${xsrfToken}`])
        .set('X-XSRF-TOKEN', xsrfToken)
        .send({ newEmail: googleOnlyNewEmail, stepUpOtp })
      assert.equal(reqRes.status, 200)
      assert.equal(sentEmails.length, 1)
      assert.equal(sentEmails[0].to, googleOnlyNewEmail)
      const newEmailOtp = sentEmails[0].text.match(/\b(\d{6})\b/)[1]

      const commitRes = await request(app)
        .post('/api/v1/users/email/change-verify')
        .set('Cookie', [`ghoomi_session=${freshGoogleJwt}`, `XSRF-TOKEN=${xsrfToken}`])
        .set('X-XSRF-TOKEN', xsrfToken)
        .send({ otp: newEmailOtp })
      assert.equal(commitRes.status, 200)
      assert.equal(commitRes.body.user.email, googleOnlyNewEmail)
      assert.equal(commitRes.body.user.emailVerified, true)
    })

    await t.test('SEC-005: OTP endpoints prevent account enumeration across existing and unknown targets', async () => {
      const unknownEmail = `nobody.enum.${stamp}@example.com`
      const firstForgot = await request(app).post('/api/v1/auth/password/forgot').send({ email: unknownEmail })
      assert.equal(firstForgot.status, 200)
      const secondForgot = await request(app).post('/api/v1/auth/password/forgot').send({ email: unknownEmail })
      assert.equal(secondForgot.status, 429)

      const firstLoginOtp = await request(app).post('/api/v1/auth/email/send-otp').send({ email: unknownEmail })
      assert.equal(firstLoginOtp.status, 200)
      const secondLoginOtp = await request(app).post('/api/v1/auth/email/send-otp').send({ email: unknownEmail })
      assert.equal(secondLoginOtp.status, 429)
    })

    await t.test('SEC-007: Trip preferences reject unsafe $, dot, depth, and oversized payloads cleanly', async () => {
      const badDollar = await request(app)
        .post('/api/v1/trips')
        .set('Cookie', userCookies)
        .set('X-XSRF-TOKEN', extractXsrf(userCookies))
        .send({
          title: 'Malicious Prefs',
          originLabel: 'Delhi',
          destinationLabel: 'Goa',
          startDate: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
          endDate: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
          preferences: { $where: '1 == 1' },
        })
      assert.equal(badDollar.status, 400)

      const deepObj = await request(app)
        .post('/api/v1/trips')
        .set('Cookie', userCookies)
        .set('X-XSRF-TOKEN', extractXsrf(userCookies))
        .send({
          title: 'Deep Prefs',
          originLabel: 'Delhi',
          destinationLabel: 'Goa',
          startDate: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
          endDate: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
          preferences: { a: { b: { c: 'too deep' } } },
        })
      assert.equal(deepObj.status, 400)

      const sanitizedOk = await request(app)
        .post('/api/v1/trips')
        .set('Cookie', userCookies)
        .set('X-XSRF-TOKEN', extractXsrf(userCookies))
        .send({
          title: 'Clean Prefs',
          originLabel: 'Delhi',
          destinationLabel: 'Goa',
          startDate: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
          endDate: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
          preferences: { pace: '<b>RELAXED</b>', notes: 'Morning trains' },
        })
      assert.equal(sanitizedOk.status, 201)
      assert.equal(sanitizedOk.body.data.preferences.pace, 'bRELAXED/b')
    })

    await t.test('SEC-008: Google OAuth strictly rejects missing email_verified, missing sub, and mismatched googleSub', async () => {
      setOAuthFetchForTests(async () => ({
        ok: true,
        status: 200,
        async json() {
          return { sub: 'sub-x', email: 'oauth.unverified@example.com' }
        },
      }))
      await assert.rejects(
        () => fetchGoogleUserInfo({ accessToken: 'tok' }),
        (e) => e && e.code === 'OAUTH_EMAIL_UNVERIFIED'
      )

      setOAuthFetchForTests(async () => ({
        ok: true,
        status: 200,
        async json() {
          return { email: 'oauth.nosub@example.com', email_verified: true }
        },
      }))
      await assert.rejects(
        () => fetchGoogleUserInfo({ accessToken: 'tok' }),
        (e) => e && e.code === 'OAUTH_SUB_MISSING'
      )

      await User.updateOne({ _id: userDoc._id }, { $set: { googleSub: `sub-owner-${stamp}` } })
      await assert.rejects(
        () =>
          processGoogleOAuthUser({
            sub: `sub-attacker-${stamp}`,
            email: newUserEmail,
            name: 'Attacker',
            picture: '',
          }),
        (e) => e && e.code === 'OAUTH_SUBJECT_MISMATCH'
      )
    })

    await t.test('SEC-009: Admin step-up freshness, peer-admin protection, and IP/UA AuditLog forensics', async () => {
      // Peer admin cannot be disabled
      const peerAttempt = await request(app)
        .patch(`/api/v1/admin/users/${peerAdminDoc._id}/status`)
        .set('Cookie', adminCookies)
        .set('X-XSRF-TOKEN', extractXsrf(adminCookies))
        .send({ isActive: false })
      assert.equal(peerAttempt.status, 403)
      assert.equal(peerAttempt.body.code, 'PEER_ADMIN_PROTECTED')

      // Stale (>15m) admin token fails step-up freshness check with 401
      const staleAdminJwt = jwt.sign(
        {
          sub: adminDoc._id.toString(),
          role: 'ADMIN',
          tv: 0,
          type: 'session',
          iat: Math.floor(Date.now() / 1000) - 20 * 60,
        },
        env.jwtSecret,
        { algorithm: 'HS256', expiresIn: '1d' }
      )
      const xsrfVal = extractXsrf(adminCookies)
      const staleStepup = await request(app)
        .patch(`/api/v1/admin/users/${userDoc._id}/status`)
        .set('Cookie', [`ghoomi_session=${staleAdminJwt}`, `XSRF-TOKEN=${xsrfVal}`])
        .set('X-XSRF-TOKEN', xsrfVal)
        .send({ isActive: false })
      assert.equal(staleStepup.status, 401)
      assert.equal(staleStepup.body.code, 'ADMIN_STEPUP_REQUIRED')

      // Unauthenticated (401) & active non-admin (403) cannot read audit logs
      assert.equal((await request(app).get('/api/v1/admin/audit-logs')).status, 401)
      assert.equal((await request(app).get('/api/v1/admin/audit-logs').set('Cookie', userCookies)).status, 403)

      // Fresh admin token succeeds on normal user and records requestIp + userAgent in AuditLog
      const disableUser = await request(app)
        .patch(`/api/v1/admin/users/${userDoc._id}/status`)
        .set('Cookie', adminCookies)
        .set('X-XSRF-TOKEN', extractXsrf(adminCookies))
        .set('User-Agent', 'GhoomiSecurityTestAgent/1.0')
        .send({ isActive: false })
      assert.equal(disableUser.status, 200)

      const auditEntry = await AuditLog.findOne({ targetId: userDoc._id.toString(), action: 'USER_STATUS_UPDATED' }).lean()
      assert.ok(auditEntry)
      assert.equal(auditEntry.userAgent, 'GhoomiSecurityTestAgent/1.0')

      // Authorized admin GET /admin/audit-logs returns requestIp and userAgent without sensitive fields
      const auditApiRes = await request(app).get('/api/v1/admin/audit-logs').set('Cookie', adminCookies)
      assert.equal(auditApiRes.status, 200)
      const matched = auditApiRes.body.data.find(
        (row) => row.targetId === userDoc._id.toString() && row.action === 'USER_STATUS_UPDATED'
      )
      assert.ok(matched)
      assert.equal(typeof matched.requestIp, 'string')
      assert.ok(matched.requestIp.length > 0)
      assert.equal(matched.userAgent, 'GhoomiSecurityTestAgent/1.0')
      assert.equal(matched.passwordHash, undefined)
    })

    await t.test('SEC-013: Booking derives authoritative integer-paise total server-side ignoring tampered client values', async () => {
      await User.updateOne({ _id: userDoc._id }, { $set: { isActive: true } })
      const relogin = await request(app).post('/api/v1/auth/login').send({ email: newUserEmail, password })
      assert.equal(relogin.status, 200)
      userCookies = relogin.headers['set-cookie'] || []
      const bookingRes = await request(app)
        .post('/api/v1/bookings')
        .set('Cookie', userCookies)
        .set('X-XSRF-TOKEN', extractXsrf(userCookies))
        .send({
          packageId: pkgDoc._id.toString(),
          serviceName: pkgDoc.title,
          serviceCategory: 'holiday',
          destination: 'Coorg',
          travelDate: new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10),
          travellerCount: 3,
          totalAmountMinor: 1, // Tampered client value must be ignored
          status: 'CONFIRMED_BY_PROVIDER',
          paymentStatus: 'VERIFIED_PAID',
        })
      assert.equal(bookingRes.status, 201)
      assert.equal(bookingRes.body.booking.totalAmountMinor, 4500000)
      assert.equal(bookingRes.body.booking.status, 'PENDING_REVIEW')
      assert.equal(bookingRes.body.booking.paymentStatus, 'UNPAID')
    })
  }
)
