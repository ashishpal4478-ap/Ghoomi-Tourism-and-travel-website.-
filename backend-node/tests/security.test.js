const test = require('node:test')
const assert = require('node:assert/strict')
const request = require('supertest')
const mongoose = require('mongoose')

process.env.NODE_ENV = 'test'

const express = require('express')
const env = require('../src/config/env')
const { connectToDatabase } = require('../src/config/db')
const { createApp } = require('../src/app')
const { requireRole } = require('../src/middleware/role')
const { createRateLimiters } = require('../src/middleware/rateLimiters')
const {
  maskEmail,
  sendOtpEmail,
  setMailTransporterForTests,
} = require('../src/utils/mailer')
const User = require('../src/models/User')
const Booking = require('../src/models/Booking')
const Notification = require('../src/models/Notification')

const hasRealMongo =
  Boolean(env.mongodbUri) &&
  !env.mongodbUri.includes('YOUR_PASSWORD') &&
  !env.mongodbUri.includes('<db_password>')

test('assertRequiredSecrets fails fast on missing, placeholder, short, or duplicate secrets', () => {
  assert.throws(() =>
    env.assertRequiredSecrets({
      nodeEnv: 'production',
      jwtSecret: '',
      resetTokenSecret: 'a'.repeat(32),
    })
  )
  assert.throws(() =>
    env.assertRequiredSecrets({
      nodeEnv: 'production',
      jwtSecret: 'replace_with_strong_random_jwt_secret',
      resetTokenSecret: 'b'.repeat(32),
    })
  )
  assert.throws(() =>
    env.assertRequiredSecrets({
      nodeEnv: 'production',
      jwtSecret: 'short',
      resetTokenSecret: 'b'.repeat(32),
    })
  )
  assert.throws(() =>
    env.assertRequiredSecrets({
      nodeEnv: 'production',
      jwtSecret: 'a'.repeat(32),
      resetTokenSecret: 'a'.repeat(32),
    })
  )
  assert.doesNotThrow(() =>
    env.assertRequiredSecrets({
      nodeEnv: 'production',
      jwtSecret: 'a'.repeat(32),
      resetTokenSecret: 'b'.repeat(32),
    })
  )
})

test('requireRole enforces authentication (401) and RBAC authorization (403)', () => {
  const adminOnly = requireRole('ADMIN')

  // Unauthenticated -> 401
  let status1 = null
  adminOnly(
    {},
    {
      status(code) {
        status1 = code
        return this
      },
      json() {
        return this
      },
    },
    () => assert.fail('Must not allow unauthenticated')
  )
  assert.equal(status1, 401)

  // Non-admin role -> 403
  let status2 = null
  adminOnly(
    { user: { role: 'USER' } },
    {
      status(code) {
        status2 = code
        return this
      },
      json() {
        return this
      },
    },
    () => assert.fail('Must not allow USER on ADMIN route')
  )
  assert.equal(status2, 403)

  // Authorized role -> next()
  let nextCalled = false
  adminOnly(
    { user: { role: 'ADMIN' } },
    {
      status() {
        assert.fail('Must not send error status')
      },
    },
    () => {
      nextCalled = true
    }
  )
  assert.equal(nextCalled, true)
})

test('createRateLimiters enforces 429 limits with standard headers', async () => {
  const { authLimiter, otpLimiter } = createRateLimiters({ authMax: 2, otpMax: 1, apiMax: 5 })
  const miniApp = express()
  miniApp.post('/auth', authLimiter, (_req, res) => res.status(200).json({ ok: true }))
  miniApp.post('/otp', otpLimiter, (_req, res) => res.status(200).json({ ok: true }))

  const a1 = await request(miniApp).post('/auth')
  assert.equal(a1.status, 200)
  assert.equal(a1.headers['ratelimit-limit'], '2')
  const a2 = await request(miniApp).post('/auth')
  assert.equal(a2.status, 200)
  const a3 = await request(miniApp).post('/auth')
  assert.equal(a3.status, 429)
  assert.equal(a3.body.success, false)

  const o1 = await request(miniApp).post('/otp')
  assert.equal(o1.status, 200)
  const o2 = await request(miniApp).post('/otp')
  assert.equal(o2.status, 429)
})

test('HTML + plain-text OTP mailer includes security advisory, masks emails, and hides internal SMTP errors', async () => {
  assert.equal(maskEmail('traveler@example.com'), 't***r@example.com')
  assert.equal(maskEmail('ab@example.com'), 'a***@example.com')

  let capturedMail = null
  setMailTransporterForTests({
    async sendMail(opts) {
      capturedMail = opts
      return { messageId: 'msg-1' }
    },
  })

  await sendOtpEmail({ to: 'traveler@example.com', otp: '482910', name: 'Asha' })
  assert.equal(capturedMail.to, 'traveler@example.com')
  assert.equal(capturedMail.subject, 'Your Ghoomi Password Reset Code')
  assert.ok(capturedMail.text.includes('482910'))
  assert.ok(capturedMail.text.includes('10 minutes'))
  assert.ok(capturedMail.text.includes('DO NOT share'))
  assert.ok(capturedMail.html.includes('482910'))
  assert.ok(capturedMail.html.includes('10 minutes'))
  assert.ok(capturedMail.html.includes('Never share this verification code'))

  setMailTransporterForTests({
    async sendMail() {
      throw new Error('SMTP connection timeout smtp.gmail.com:587')
    },
  })

  await assert.rejects(
    () => sendOtpEmail({ to: 'traveler@example.com', otp: '482910', name: 'Asha' }),
    (err) =>
      err.code === 'EMAIL_DELIVERY_FAILED' &&
      !err.message.includes('smtp.gmail.com') &&
      !err.message.includes('587')
  )
  setMailTransporterForTests(null)
})

test('Phase 1 HTTP security controls, negative OTP flows, and booking guards', { skip: !hasRealMongo }, async (t) => {
  const runId = `${Date.now()}-${Math.floor(Math.random() * 1000)}`
  const email = `sec.test.${runId}@example.com`
  const phone = `96${String(Date.now()).slice(-8)}`
  const password = 'GhoomiSec@2026!'
  const newPassword = 'GhoomiNewSec@2026!'

  let app
  let userId
  let sendCount = 0
  let capturedOtp = null

  t.before(async () => {
    const conn = await connectToDatabase()
    assert.equal(conn.connected, true, `Expected MongoDB connection: ${conn.error}`)
    app = createApp()

    setMailTransporterForTests({
      async sendMail(opts) {
        sendCount += 1
        const match = String(opts.text || '').match(/\b(\d{6})\b/)
        capturedOtp = match ? match[1] : null
        return { messageId: `sec-${runId}-${sendCount}` }
      },
    })
  })

  t.after(async () => {
    setMailTransporterForTests(null)
    if (mongoose.connection.readyState === 1) {
      if (userId) {
        await Booking.deleteMany({ user: userId })
        await Notification.deleteMany({ user: userId })
      }
      await User.deleteMany({ email })
      await mongoose.disconnect()
    }
  })

  await t.test('1. CSRF endpoint issues cookie and Origin/Referer/XSRF guards block cross-site attacks', async () => {
    const csrfRes = await request(app).get('/api/v1/auth/csrf')
    assert.equal(csrfRes.status, 200)
    const setCookies = csrfRes.headers['set-cookie'] || []
    const xsrfPair = setCookies.find((c) => c.startsWith('XSRF-TOKEN='))
    assert.ok(xsrfPair)
    const xsrfToken = xsrfPair.split(';')[0].split('=')[1]

    // Blocked disallowed Origin and null sandboxed Origin
    const badOrigin = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', 'https://evil-attacker.example')
      .send({ email, password })
    assert.equal(badOrigin.status, 403)

    const nullOrigin = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', 'null')
      .send({ email, password })
    assert.equal(nullOrigin.status, 403)

    // Blocked Sec-Fetch-Site: cross-site unconditionally
    const crossSite = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', 'http://localhost:3000')
      .set('Sec-Fetch-Site', 'cross-site')
      .send({ email, password })
    assert.equal(crossSite.status, 403)

    // Blocked disallowed Referer
    const badReferer = await request(app)
      .post('/api/v1/auth/login')
      .set('Referer', 'https://evil-attacker.example/phish')
      .send({ email, password })
    assert.equal(badReferer.status, 403)

    // Blocked missing/mismatched X-XSRF-TOKEN when XSRF-TOKEN cookie is present
    const badCsrf = await request(app)
      .post('/api/v1/auth/login')
      .set('Cookie', `XSRF-TOKEN=${xsrfToken}`)
      .set('X-XSRF-TOKEN', 'wrong-token')
      .send({ email, password })
    assert.equal(badCsrf.status, 403)

    // Allowed when Origin and matching X-XSRF-TOKEN header are provided (reaches auth -> 401 for non-existent user)
    const validCsrf = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', 'http://localhost:3000')
      .set('Cookie', `XSRF-TOKEN=${xsrfToken}`)
      .set('X-XSRF-TOKEN', xsrfToken)
      .send({ email, password })
    assert.equal(validCsrf.status, 401)
  })

  await t.test('2. Zod rejects NoSQL operator object injection cleanly with 400', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: { $gt: '' }, password: { $ne: '' } })
    assert.equal(res.status, 400)
    assert.equal(res.body.success, false)
  })

  await t.test('3. Logout increments tokenVersion and revokes existing session JWT', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send({
      name: 'Security User',
      email,
      phone,
      password,
    })
    assert.equal(reg.status, 201)
    userId = reg.body.user.id
    assert.equal(reg.headers['set-cookie'], undefined)
    assert.match(String(capturedOtp), /^\d{6}$/)

    const verifySignup = await request(app).post('/api/v1/auth/signup/verify-otp').send({
      email,
      otp: capturedOtp,
    })
    assert.equal(verifySignup.status, 200)

    const loginRes = await request(app).post('/api/v1/auth/login').send({ email, password })
    assert.equal(loginRes.status, 200)
    const cookies = loginRes.headers['set-cookie']
    const sessionCookie = cookies.find((c) => c.startsWith('ghoomi_session=')).split(';')[0]
    const xsrfPair = cookies.find((c) => c.startsWith('XSRF-TOKEN=')).split(';')[0]
    const xsrfToken = xsrfPair.split('=')[1]

    const meBefore = await request(app).get('/api/v1/auth/me').set('Cookie', sessionCookie)
    assert.equal(meBefore.status, 200)

    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .set('Cookie', [sessionCookie, xsrfPair])
      .set('X-XSRF-TOKEN', xsrfToken)
    assert.equal(logoutRes.status, 200)

    const meAfter = await request(app).get('/api/v1/auth/me').set('Cookie', sessionCookie)
    assert.equal(meAfter.status, 401)
  })

  await t.test('4. Password recovery: anti-enumeration, SMTP fail rollback, cooldown, expiry, 5-attempt lock, and token revocation', async () => {
    // Anti-enumeration on unknown email does NOT send email
    const beforeCount = sendCount
    const unknown = await request(app)
      .post('/api/v1/auth/password/forgot')
      .send({ email: `nobody.${runId}@example.com` })
    assert.equal(unknown.status, 200)
    assert.equal(sendCount, beforeCount)

    // SMTP failure rolls back OTP so user is NOT trapped in cooldown
    setMailTransporterForTests({
      async sendMail() {
        throw new Error('SMTP connection timed out')
      },
    })
    const smtpFail = await request(app).post('/api/v1/auth/password/forgot').send({ email })
    assert.equal(smtpFail.status, 502)
    assert.equal(smtpFail.body.success, false)

    // Restore mailer and retry immediately -> succeeds (no false cooldown after failed send)
    setMailTransporterForTests({
      async sendMail(opts) {
        sendCount += 1
        const match = String(opts.text || '').match(/\b(\d{6})\b/)
        capturedOtp = match ? match[1] : null
        return { messageId: `sec-retry-${runId}` }
      },
    })
    const okForgot = await request(app).post('/api/v1/auth/password/forgot').send({ email })
    assert.equal(okForgot.status, 200)
    assert.equal(okForgot.body.message, unknown.body.message)
    assert.match(String(capturedOtp), /^\d{6}$/)

    // Immediate 2nd request within 60s hits cooldown 429
    const cooldownRes = await request(app).post('/api/v1/auth/password/forgot').send({ email })
    assert.equal(cooldownRes.status, 429)

    // 5 failed OTP attempts lock out verification
    for (let i = 1; i <= 4; i += 1) {
      const bad = await request(app).post('/api/v1/auth/password/verify-otp').send({ email, otp: '000000' })
      assert.equal(bad.status, 400)
    }
    const fifthBad = await request(app).post('/api/v1/auth/password/verify-otp').send({ email, otp: '000000' })
    assert.equal(fifthBad.status, 429)

    // Expired OTP is rejected
    await User.updateOne(
      { _id: userId },
      {
        $set: {
          'passwordResetOtp.attempts': 0,
          'passwordResetOtp.used': false,
          'passwordResetOtp.expiresAt': new Date(Date.now() - 60_000),
        },
      }
    )
    const expiredRes = await request(app).post('/api/v1/auth/password/verify-otp').send({ email, otp: capturedOtp })
    assert.equal(expiredRes.status, 400)

    // Login first to obtain an active session token BEFORE password reset
    const loginRes = await request(app).post('/api/v1/auth/login').send({ email, password })
    assert.equal(loginRes.status, 200)
    const oldSessionCookie = loginRes.headers['set-cookie'].find((c) => c.startsWith('ghoomi_session=')).split(';')[0]

    // Restore valid expiry, verify OTP, and reset password
    await User.updateOne(
      { _id: userId },
      {
        $set: {
          'passwordResetOtp.attempts': 0,
          'passwordResetOtp.used': false,
          'passwordResetOtp.expiresAt': new Date(Date.now() + 10 * 60_000),
        },
      }
    )
    const verifyOk = await request(app).post('/api/v1/auth/password/verify-otp').send({ email, otp: capturedOtp })
    assert.equal(verifyOk.status, 200)
    const verifyCookies = verifyOk.headers['set-cookie'] || []
    const resetCookie = verifyCookies.find((c) => c.startsWith('ghoomi_reset_grant=')).split(';')[0]
    const resetXsrfPair = verifyCookies.find((c) => c.startsWith('XSRF-TOKEN=')).split(';')[0]
    const resetXsrfToken = resetXsrfPair.split('=')[1]

    // Replaying same OTP fails
    const replayOtp = await request(app).post('/api/v1/auth/password/verify-otp').send({ email, otp: capturedOtp })
    assert.equal(replayOtp.status, 400)

    const resetOk = await request(app)
      .post('/api/v1/auth/password/reset')
      .set('Cookie', [resetCookie, resetXsrfPair])
      .set('X-XSRF-TOKEN', resetXsrfToken)
      .send({ newPassword })
    assert.equal(resetOk.status, 200)

    // Old session JWT issued before reset MUST be rejected (401)
    const staleMe = await request(app).get('/api/v1/auth/me').set('Cookie', oldSessionCookie)
    assert.equal(staleMe.status, 401)

    // Replaying reset grant cookie MUST be rejected (401)
    const replayReset = await request(app)
      .post('/api/v1/auth/password/reset')
      .set('Cookie', [resetCookie, resetXsrfPair])
      .set('X-XSRF-TOKEN', resetXsrfToken)
      .send({ newPassword: 'AnotherPassword@2026!' })
    assert.equal(replayReset.status, 401)
  })

  await t.test('5. Booking past-date rejection, confirmed-cancel guard, and payment 503 guard', async () => {
    const loginRes = await request(app).post('/api/v1/auth/login').send({ email, password: newPassword })
    assert.equal(loginRes.status, 200)
    const loginCookies = loginRes.headers['set-cookie'] || []
    const sessionCookie = loginCookies.find((c) => c.startsWith('ghoomi_session=')).split(';')[0]
    const xsrfPair = loginCookies.find((c) => c.startsWith('XSRF-TOKEN=')).split(';')[0]
    const xsrfToken = xsrfPair.split('=')[1]
    const authCookies = [sessionCookie, xsrfPair]

    // Past travelDate -> 400
    const pastBooking = await request(app)
      .post('/api/v1/bookings')
      .set('Cookie', authCookies)
      .set('X-XSRF-TOKEN', xsrfToken)
      .send({
        serviceName: 'Past Trip Attempt',
        serviceCategory: 'holiday',
        travelDate: '2020-01-01',
        destination: 'Jaipur',
        travellerCount: 1,
      })
    assert.equal(pastBooking.status, 400)

    // Future booking -> 201, then confirm in DB and attempt cancel -> 409
    const futureDate = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
    const validBooking = await request(app)
      .post('/api/v1/bookings')
      .set('Cookie', authCookies)
      .set('X-XSRF-TOKEN', xsrfToken)
      .send({
        serviceName: 'Jaipur Royal Heritage',
        serviceCategory: 'tour',
        travelDate: futureDate,
        destination: 'Jaipur',
        travellerCount: 2,
      })
    assert.equal(validBooking.status, 201)
    const bookingId = validBooking.body.booking._id

    await Booking.updateOne({ _id: bookingId }, { $set: { status: 'CONFIRMED_BY_PROVIDER' } })
    const cancelConfirmed = await request(app)
      .patch(`/api/v1/bookings/${bookingId}/cancel`)
      .set('Cookie', authCookies)
      .set('X-XSRF-TOKEN', xsrfToken)
      .send({})
    assert.equal(cancelConfirmed.status, 409)

    // Payment execution fail-closed -> 503
    const payRes = await request(app)
      .post('/api/v1/payments')
      .set('Cookie', authCookies)
      .set('X-XSRF-TOKEN', xsrfToken)
      .send({ amountPaise: 10000 })
    assert.equal(payRes.status, 503)
  })
})
