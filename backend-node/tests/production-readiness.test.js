const { pathToFileURL } = require('node:url')
const path = require('path')
const test = require('node:test')
const assert = require('node:assert/strict')
const request = require('supertest')
const mongoose = require('mongoose')
const bcrypt = require('bcryptjs')

process.env.NODE_ENV = 'test'

const env = require('../src/config/env')
const { connectToDatabase } = require('../src/config/db')
const { createApp } = require('../src/app')
const { sanitizeLogText } = require('../src/utils/normalize')
const { generateTotpCode } = require('../src/utils/totp')
const { createRateLimiters } = require('../src/middleware/rateLimiters')
const { setSessionCookie, verifySessionJwt } = require('../src/middleware/auth')
const User = require('../src/models/User')
const Booking = require('../src/models/Booking')
const AuditLog = require('../src/models/AuditLog')
const { Trip } = require('../src/models/Trip')

const hasRealMongo =
  Boolean(env.mongodbUri) &&
  !env.mongodbUri.includes('YOUR_PASSWORD') &&
  !env.mongodbUri.includes('<db_password>')

function extractXsrf(cookies) {
  const pair = (cookies || []).find((c) => c.startsWith('XSRF-TOKEN='))
  return pair ? pair.split(';')[0].split('=')[1] : ''
}

test('Reliability: sanitizeLogText masks emails, phone numbers, Mongo URIs, and JWTs', () => {
  const raw =
    'Error for alice.smith@example.com phone +919876543210 using mongodb+srv://user:secret@cluster.mongodb.net/ghoomi_db token Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjMifQ.signature123456'
  const scrubbed = sanitizeLogText(raw, 400)
  assert.equal(scrubbed.includes('alice.smith@example.com'), false)
  assert.equal(scrubbed.includes('9876543210'), false)
  assert.equal(scrubbed.includes('user:secret@'), false)
  assert.equal(scrubbed.includes('signature123456'), false)
  assert.equal(scrubbed.includes('[EMAIL_REDACTED]'), true)
  assert.equal(scrubbed.includes('[PHONE_REDACTED]'), true)
  assert.equal(scrubbed.includes('mongodb://[REDACTED]'), true)
})

test('Scalability: createRateLimiters accepts a custom shared storeFactory and enforces limits', async () => {
  const seenBuckets = []
  function createCustomStore(bucket) {
    seenBuckets.push(bucket)
    const counts = new Map()
    return {
      async increment(key) {
        const next = (counts.get(key) || 0) + 1
        counts.set(key, next)
        return { totalHits: next, resetTime: new Date(Date.now() + 60000) }
      },
      async decrement(key) {
        const cur = counts.get(key) || 0
        counts.set(key, Math.max(0, cur - 1))
      },
      async resetKey(key) {
        counts.delete(key)
      },
    }
  }

  const express = require('express')
  const { authLimiter } = createRateLimiters({ authMax: 2, storeFactory: createCustomStore })
  assert.deepEqual(seenBuckets.sort(), ['admin', 'api', 'auth', 'otp'])

  const mini = express()
  mini.use('/auth', authLimiter, (_req, res) => res.json({ ok: true }))
  const r1 = await request(mini).get('/auth')
  const r2 = await request(mini).get('/auth')
  const r3 = await request(mini).get('/auth')
  assert.equal(r1.status, 200)
  assert.equal(r2.status, 200)
  assert.equal(r3.status, 429)
})

test('Performance: frontend authApi.me deduplicates concurrent burst calls and supports bypassCache', async () => {
  const authApiUrl = pathToFileURL(path.resolve(__dirname, '../../frontend/src/services/auth-api.ts')).href
  const { authApi, invalidateSessionCache } = await import(authApiUrl)
  const savedFetch = globalThis.fetch
  let meFetchCount = 0

  try {
    invalidateSessionCache()
    globalThis.fetch = async (url) => {
      if (String(url).includes('/auth/me')) {
        meFetchCount += 1
        await new Promise((r) => setTimeout(r, 15))
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            user: {
              id: 'u-dedupe',
              name: 'Test User',
              email: 'test@example.com',
              phone: '',
              accountType: 'traveller',
              role: 'USER',
              preferences: {
                preferredCity: '',
                travelStyle: 'balanced',
                currency: 'INR',
                emergencyContactName: '',
                emergencyContactPhone: '',
              },
              isActive: true,
            },
          }),
        }
      }
      throw new Error(`Unexpected fetch URL: ${url}`)
    }

    const [a, b, c] = await Promise.all([authApi.me(), authApi.me(), authApi.me()])
    assert.equal(meFetchCount, 1)
    assert.equal(a.user.id, 'u-dedupe')
    assert.equal(b.user.id, 'u-dedupe')
    assert.equal(c.user.id, 'u-dedupe')

    await authApi.me({ bypassCache: true })
    assert.equal(meFetchCount, 2)
  } finally {
    invalidateSessionCache()
    globalThis.fetch = savedFetch
  }
})

test('Production Hardening Integration Suite (Health, RequestId, Cache, Bounded Queries, Atomic Cancel & TOTP MFA)', { skip: !hasRealMongo }, async (t) => {
  const conn = await connectToDatabase()
  assert.equal(conn.connected, true)

  const app = createApp()
  const runId = Date.now()
  const userEmail = `prod-user-${runId}@example.com`
  const otherEmail = `prod-other-${runId}@example.com`
  const adminEmail = `prod-admin-${runId}@example.com`
  const password = 'ProdReady@Password1'
  const passwordHash = await bcrypt.hash(password, 10)

  const createdUsers = []
  t.after(async () => {
    const ids = createdUsers.map((u) => u._id)
    if (ids.length > 0) {
      await Booking.deleteMany({ user: { $in: ids } })
      await Trip.deleteMany({ owner: { $in: ids } })
      await AuditLog.deleteMany({ actor: { $in: ids } })
      await User.deleteMany({ _id: { $in: ids } })
    }
    await mongoose.disconnect()
  })

  const [userDoc, otherDoc, adminDoc] = await Promise.all([
    User.create({
      name: 'Prod Test User',
      email: userEmail,
      phone: `+919820${String(runId).slice(-6)}`,
      phoneVerified: true,
      phoneVerifiedAt: new Date(),
      passwordHash,
      role: 'USER',
      accountType: 'traveller',
      authProviders: ['local'],
      emailVerifiedAt: new Date(),
      verificationStatus: 'VERIFIED',
      isActive: true,
    }),
    User.create({
      name: 'Prod Other User',
      email: otherEmail,
      passwordHash,
      role: 'USER',
      accountType: 'traveller',
      authProviders: ['local'],
      emailVerifiedAt: new Date(),
      verificationStatus: 'VERIFIED',
      isActive: true,
    }),
    User.create({
      name: 'Prod Admin User',
      email: adminEmail,
      passwordHash,
      role: 'ADMIN',
      accountType: 'traveller',
      authProviders: ['local'],
      emailVerifiedAt: new Date(),
      verificationStatus: 'VERIFIED',
      isActive: true,
    }),
  ])
  createdUsers.push(userDoc, otherDoc, adminDoc)

  await t.test('1. Root /, /api/v1 index, health live/ready endpoints, x-powered-by disabled, X-Request-Id echoed or regenerated, and public cache headers', async () => {
    const [rootRes, apiBaseRes, notFoundRes] = await Promise.all([
      request(app).get('/'),
      request(app).get('/api/v1'),
      request(app).get('/api/v1/route-that-does-not-exist'),
    ])
    assert.equal(rootRes.status, 200)
    assert.equal(rootRes.body.success, true)
    assert.equal(rootRes.body.apiBase, '/api/v1')
    assert.equal(apiBaseRes.status, 200)
    assert.equal(apiBaseRes.body.success, true)
    assert.equal(apiBaseRes.body.endpoints.auth, '/api/v1/auth')
    assert.equal(notFoundRes.status, 404)
    assert.equal(notFoundRes.body.message, 'API route not found.')

    const liveRes = await request(app)
      .get('/api/v1/health/live')
      .set('X-Request-Id', 'req_custom_trace_01')
    assert.equal(liveRes.status, 200)
    assert.equal(liveRes.headers['x-powered-by'], undefined)
    assert.equal(liveRes.headers['x-request-id'], 'req_custom_trace_01')
    assert.equal(liveRes.body.data.status, 'ALIVE')

    const unsafeHeaderRes = await request(app)
      .get('/api/v1/health/ready')
      .set('X-Request-Id', 'invalid!id with spaces')
    assert.equal(unsafeHeaderRes.status, 200)
    assert.equal(unsafeHeaderRes.body.data.status, 'READY')
    assert.equal(unsafeHeaderRes.body.data.database.ping, true)
    assert.match(unsafeHeaderRes.headers['x-request-id'], /^[0-9a-f-]{36}$/i)

    const [pkgRes, safetyRes] = await Promise.all([
      request(app).get('/api/v1/packages'),
      request(app).get('/api/v1/safety/resources'),
    ])
    assert.equal(pkgRes.status, 200)
    assert.match(pkgRes.headers['cache-control'] || '', /public, max-age=60/)
    assert.equal(safetyRes.status, 200)
    assert.match(safetyRes.headers['cache-control'] || '', /public, max-age=60/)
  })

  await t.test('2. Bounded list queries enforce limit= and atomic cancel blocks confirmed/cross-user cancellations', async () => {
    const agent = request.agent(app)
    const loginRes = await agent.post('/api/v1/auth/login').send({ identifier: userEmail, password })
    assert.equal(loginRes.status, 200)

    const futureDate = new Date(Date.now() + 10 * 86400000)
    const [b1, b2, b3] = await Booking.create([
      {
        bookingCode: `GHM-PR-${runId}-1`,
        user: userDoc._id,
        serviceName: 'Hotel Alpha',
        serviceCategory: 'hotel',
        customerName: userDoc.name,
        customerEmail: userEmail,
        customerPhone: userDoc.phone,
        travelDate: futureDate,
        destination: 'Jaipur',
        travellerCount: 1,
        status: 'PENDING_REVIEW',
        paymentStatus: 'UNPAID',
        totalAmountMinor: 100000,
      },
      {
        bookingCode: `GHM-PR-${runId}-2`,
        user: userDoc._id,
        serviceName: 'Hotel Beta',
        serviceCategory: 'hotel',
        customerName: userDoc.name,
        customerEmail: userEmail,
        customerPhone: userDoc.phone,
        travelDate: futureDate,
        destination: 'Goa',
        travellerCount: 1,
        status: 'CONFIRMED_BY_PROVIDER',
        paymentStatus: 'UNPAID',
        totalAmountMinor: 200000,
      },
      {
        bookingCode: `GHM-PR-${runId}-3`,
        user: otherDoc._id,
        serviceName: 'Other User Trip',
        serviceCategory: 'tour',
        customerName: otherDoc.name,
        customerEmail: otherEmail,
        customerPhone: '+919820000001',
        travelDate: futureDate,
        destination: 'Manali',
        travellerCount: 1,
        status: 'PENDING_REVIEW',
        paymentStatus: 'UNPAID',
        totalAmountMinor: 150000,
      },
    ])

    const listBounded = await agent.get('/api/v1/bookings?limit=1')
    assert.equal(listBounded.status, 200)
    assert.equal(listBounded.body.bookings.length, 1)

    const xsrf = extractXsrf(loginRes.headers['set-cookie'])
    const cancelConfirmed = await agent
      .patch(`/api/v1/bookings/${b2._id}/cancel`)
      .set('X-XSRF-TOKEN', xsrf)
    assert.equal(cancelConfirmed.status, 409)

    const cancelOther = await agent
      .patch(`/api/v1/bookings/${b3._id}/cancel`)
      .set('X-XSRF-TOKEN', xsrf)
    assert.equal(cancelOther.status, 403)

    const cancelHappy = await agent
      .patch(`/api/v1/bookings/${b1._id}/cancel`)
      .set('X-XSRF-TOKEN', xsrf)
    assert.equal(cancelHappy.status, 200)
    assert.equal(cancelHappy.body.booking.status, 'CANCELLED')
  })

  await t.test('3. TOTP MFA setup, encryption at rest, login challenge, recovery single-use, replay defense, admin gate, and disable', async () => {
    const adminAgent = request.agent(app)
    const loginRes = await adminAgent.post('/api/v1/auth/login').send({ identifier: adminEmail, password })
    assert.equal(loginRes.status, 200)
    let xsrf = extractXsrf(loginRes.headers['set-cookie'])

    // Setup pending secret
    const setupRes = await adminAgent.post('/api/v1/auth/mfa/setup').set('X-XSRF-TOKEN', xsrf).send({})
    assert.equal(setupRes.status, 200)
    assert.ok(setupRes.body.secret)
    assert.match(setupRes.body.otpauthUri, /^otpauth:\/\/totp\/Ghoomi:/)
    const secret = setupRes.body.secret

    // Confirm raw DB stores encrypted secret, not plaintext
    const dbUserDuringSetup = await User.findById(adminDoc._id).select('+mfa.pendingSecretEncrypted')
    assert.ok(dbUserDuringSetup.mfa.pendingSecretEncrypted)
    assert.equal(dbUserDuringSetup.mfa.pendingSecretEncrypted.includes(secret), false)

    // Invalid code rejected on enable
    const badEnable = await adminAgent
      .post('/api/v1/auth/mfa/enable')
      .set('X-XSRF-TOKEN', xsrf)
      .send({ totpCode: '000000' })
    assert.equal(badEnable.status, 400)

    // Enable with valid TOTP
    const enableCode = generateTotpCode(secret)
    const enableRes = await adminAgent
      .post('/api/v1/auth/mfa/enable')
      .set('X-XSRF-TOKEN', xsrf)
      .send({ totpCode: enableCode })
    assert.equal(enableRes.status, 200)
    assert.equal(enableRes.body.mfaEnabled, true)
    assert.equal(enableRes.body.recoveryCodes.length, 8)
    assert.equal(enableRes.body.user.secretEncrypted, undefined)
    const recoveryCodes = enableRes.body.recoveryCodes
    xsrf = extractXsrf(enableRes.headers['set-cookie'])

    // Fresh login on a new agent requires MFA challenge and does NOT unlock /auth/me yet
    const freshAgent = request.agent(app)
    const mfaLoginRes = await freshAgent
      .post('/api/v1/auth/login')
      .send({ identifier: adminEmail, password })
    assert.equal(mfaLoginRes.status, 200)
    assert.equal(mfaLoginRes.body.mfaRequired, true)
    assert.equal(mfaLoginRes.body.user, undefined)

    const unverifiedMe = await freshAgent.get('/api/v1/auth/me')
    assert.equal(unverifiedMe.status, 401)

    const challengeXsrf = extractXsrf(mfaLoginRes.headers['set-cookie'])

    // CSRF guard enforces token on mfa/verify when challenge cookie exists
    const missingCsrfMfa = await freshAgent.post('/api/v1/auth/mfa/verify').send({ code: recoveryCodes[0] })
    assert.equal(missingCsrfMfa.status, 403)

    // Wrong recovery/TOTP code rejected
    const badVerify = await freshAgent
      .post('/api/v1/auth/mfa/verify')
      .set('X-XSRF-TOKEN', challengeXsrf)
      .send({ code: 'ZZZZ-YYYY' })
    assert.equal(badVerify.status, 401)

    // Same TOTP step from enablement is blocked by lastUsedStep replay defense
    const replayTotp = await freshAgent
      .post('/api/v1/auth/mfa/verify')
      .set('X-XSRF-TOKEN', challengeXsrf)
      .send({ code: enableCode })
    assert.equal(replayTotp.status, 401)

    // Single-use recovery code succeeds and grants MFA-verified admin session
    const verifyRes = await freshAgent
      .post('/api/v1/auth/mfa/verify')
      .set('X-XSRF-TOKEN', challengeXsrf)
      .send({ code: recoveryCodes[0] })
    assert.equal(verifyRes.status, 200)
    assert.equal(verifyRes.body.usedRecoveryCode, true)
    assert.equal(verifyRes.body.recoveryCodesRemaining, 7)
    const verifiedXsrf = extractXsrf(verifyRes.headers['set-cookie'])

    // Admin mutation now succeeds with mfaVerified session
    const adminMutationOk = await freshAgent
      .patch(`/api/v1/admin/users/${userDoc._id}/status`)
      .set('X-XSRF-TOKEN', verifiedXsrf)
      .send({ isActive: false })
    assert.equal(adminMutationOk.status, 200)

    // If an admin holds a non-MFA session token somehow while MFA is enabled, admin mutation rejects (ADMIN_MFA_REQUIRED)
    const mockResCookies = []
    const mockRes = {
      cookie(name, val) {
        mockResCookies.push(`${name}=${val}`)
      },
    }
    const nonMfaJwt = setSessionCookie(mockRes, adminDoc, false, { mfaVerified: false })
    assert.equal(verifySessionJwt(nonMfaJwt).mfa, false)
    const blockedAdminMutation = await request(app)
      .patch(`/api/v1/admin/users/${userDoc._id}/status`)
      .set('Authorization', `Bearer ${nonMfaJwt}`)
      .send({ isActive: true })
    assert.equal(blockedAdminMutation.status, 401)
    assert.equal(blockedAdminMutation.body.code, 'ADMIN_MFA_REQUIRED')

    // Reused recovery code fails in a second login challenge
    const secondAgent = request.agent(app)
    const secondLogin = await secondAgent.post('/api/v1/auth/login').send({ identifier: adminEmail, password })
    const secondXsrf = extractXsrf(secondLogin.headers['set-cookie'])
    const reusedRecovery = await secondAgent
      .post('/api/v1/auth/mfa/verify')
      .set('X-XSRF-TOKEN', secondXsrf)
      .send({ code: recoveryCodes[0] })
    assert.equal(reusedRecovery.status, 401)

    // Disable MFA cleanly using password + valid second recovery code
    const disableRes = await freshAgent
      .post('/api/v1/auth/mfa/disable')
      .set('X-XSRF-TOKEN', verifiedXsrf)
      .send({ password, code: recoveryCodes[1] })
    assert.equal(disableRes.status, 200)
    assert.equal(disableRes.body.mfaEnabled, false)
  })
})
