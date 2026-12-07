const fs = require('fs')
const path = require('path')
const test = require('node:test')
const assert = require('node:assert/strict')
const request = require('supertest')
const mongoose = require('mongoose')

process.env.NODE_ENV = 'test'

const env = require('../src/config/env')
const { connectToDatabase } = require('../src/config/db')
const { createApp } = require('../src/app')
const User = require('../src/models/User')
const Notification = require('../src/models/Notification')
const { setMailTransporterForTests } = require('../src/utils/mailer')
const { setOAuthFetchForTests } = require('../src/services/oauthService')

const hasRealMongo =
  Boolean(env.mongodbUri) &&
  !env.mongodbUri.includes('YOUR_PASSWORD') &&
  !env.mongodbUri.includes('<db_password>')

test('Frontend signup OTP wiring keeps verification flow and countdown intact', () => {
  const signupSrc = fs.readFileSync(
    path.resolve(__dirname, '../../frontend/src/components/auth/signup-form.tsx'),
    'utf8'
  )
  const verifySrc = fs.readFileSync(
    path.resolve(__dirname, '../../frontend/src/app/(authentication)/verify-otp/page.tsx'),
    'utf8'
  )
  assert.ok(signupSrc.includes('/verify-otp?mode=signup'))
  assert.ok(verifySrc.includes('verifySignupOtp'))
  assert.ok(verifySrc.includes('resendSignupOtp'))
  assert.ok(verifySrc.includes('/login?verified=1'))
})

test('Signup Email OTP workflow: DB persistence, negative cases, cooldown, SMTP rollback, and OAuth/backward compatibility', { skip: !hasRealMongo }, async (t) => {
  const runId = `${Date.now()}-${Math.floor(Math.random() * 1000)}`
  const baseEmail = `signup.otp.${runId}@example.com`
  const basePhone = `93${String(Date.now()).slice(-8)}`
  const rollbackEmail = `signup.rollback.${runId}@example.com`
  const rollbackPhone = `92${String(Date.now()).slice(-8)}`
  const legacyEmail = `legacy.user.${runId}@example.com`
  const legacyPhone = `91${String(Date.now()).slice(-8)}`
  const pendingOAuthEmail = `pending.oauth.${runId}@example.com`
  const pendingOAuthPhone = `90${String(Date.now()).slice(-8)}`
  const password = 'SignupOtp@2026!'
  const savedOAuth = { ...env.googleOAuth }

  let app
  let capturedOtp = null
  let sendCount = 0

  const setMockMailer = () => {
    setMailTransporterForTests({
      async sendMail(opts) {
        sendCount += 1
        const match = String(opts.text || '').match(/\b(\d{6})\b/)
        capturedOtp = match ? match[1] : null
        return { messageId: `signup-otp-${runId}-${sendCount}` }
      },
    })
  }

  t.before(async () => {
    const conn = await connectToDatabase()
    assert.equal(conn.connected, true, `Expected MongoDB connection: ${conn.error}`)
    app = createApp()
    setMockMailer()
  })

  t.after(async () => {
    setMailTransporterForTests(null)
    setOAuthFetchForTests(null)
    Object.assign(env.googleOAuth, savedOAuth)
    if (mongoose.connection.readyState === 1) {
      const users = await User.find({
        email: { $in: [baseEmail, rollbackEmail, legacyEmail, pendingOAuthEmail] },
      })
        .select('_id')
        .lean()
      const userIds = users.map((u) => u._id)
      if (userIds.length > 0) {
        await Notification.deleteMany({ user: { $in: userIds } })
      }
      await User.deleteMany({
        email: { $in: [baseEmail, rollbackEmail, legacyEmail, pendingOAuthEmail] },
      })
      await mongoose.disconnect()
    }
  })

  await t.test('1. SMTP unconfigured / delivery failure rolls back ONLY newly created pending record without session', async () => {
    setMailTransporterForTests(null)
    const originalSmtp = { ...env.smtp }
    env.smtp.host = ''
    env.smtp.user = ''
    env.smtp.pass = ''

    const unconfigured = await request(app).post('/api/v1/auth/register').send({
      name: 'Rollback Unconfigured',
      email: rollbackEmail,
      phone: rollbackPhone,
      password,
    })
    Object.assign(env.smtp, originalSmtp)
    assert.equal(unconfigured.status, 503)
    assert.equal(unconfigured.headers['set-cookie'], undefined)
    assert.equal(await User.findOne({ email: rollbackEmail }), null)

    // Pre-existing user must remain untouched if another request fails SMTP delivery
    await User.create({
      name: 'Legacy Preserved',
      email: legacyEmail,
      phone: `+91${legacyPhone}`,
      passwordHash: '$2a$12$LegacyHashPlaceholderForPreservationCheck123456789012',
      isActive: true,
    })

    setMailTransporterForTests({
      async sendMail() {
        throw new Error('SMTP socket connection refused smtp.example.com:587')
      },
    })

    const transportFail = await request(app).post('/api/v1/auth/register').send({
      name: 'Rollback Fail',
      email: rollbackEmail,
      phone: rollbackPhone,
      password,
    })
    assert.equal(transportFail.status, 502)
    assert.equal(transportFail.headers['set-cookie'], undefined)
    assert.equal(await User.findOne({ email: rollbackEmail }), null)
    assert.ok(await User.findOne({ email: legacyEmail }))

    setMockMailer()
  })

  await t.test('2. Registration creates PENDING_EMAIL inactive user with hashed OTP/password and blocks login until verified', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send({
      name: 'Signup Pending',
      email: baseEmail,
      phone: basePhone,
      password,
    })
    assert.equal(reg.status, 201)
    assert.equal(reg.body.success, true)
    assert.equal(reg.body.requiresVerification, true)
    assert.equal(reg.body.retryAfterSeconds, 60)
    assert.equal(reg.headers['set-cookie'], undefined)
    assert.match(String(capturedOtp), /^\d{6}$/)

    const dbUser = await User.findOne({ email: baseEmail }).select('+passwordHash +signupOtp.otpHash').lean()
    assert.ok(dbUser)
    assert.equal(dbUser.isActive, false)
    assert.equal(dbUser.verificationStatus, 'PENDING_EMAIL')
    assert.equal(dbUser.emailVerifiedAt, null)
    assert.notEqual(dbUser.passwordHash, password)
    assert.ok(dbUser.signupOtp?.otpHash)
    assert.notEqual(dbUser.signupOtp.otpHash, capturedOtp)
    assert.equal(dbUser.signupOtp.attempts, 0)
    assert.equal(dbUser.signupOtp.used, false)
    assert.ok(new Date(dbUser.signupOtp.expiresAt).getTime() > Date.now() + 8 * 60 * 1000)

    // Login with correct password is blocked before OTP verification (403, no session)
    const blockedLogin = await request(app).post('/api/v1/auth/login').send({ email: baseEmail, password })
    assert.equal(blockedLogin.status, 403)
    assert.equal(blockedLogin.body.code, 'EMAIL_NOT_VERIFIED')
    assert.equal(blockedLogin.headers['set-cookie'], undefined)

    // Wrong password on pending account still returns generic 401 (anti-enumeration)
    const wrongPass = await request(app).post('/api/v1/auth/login').send({ email: baseEmail, password: 'WrongPassword@1!' })
    assert.equal(wrongPass.status, 401)
    assert.equal(wrongPass.body.message, 'Invalid email or password.')
  })

  await t.test('3. Duplicate email and duplicate phone are blocked even while registration is pending', async () => {
    const dupEmail = await request(app).post('/api/v1/auth/register').send({
      name: 'Dup Email',
      email: baseEmail.toUpperCase(),
      phone: '9999977777',
      password,
    })
    assert.equal(dupEmail.status, 409)

    const dupPhone = await request(app).post('/api/v1/auth/register').send({
      name: 'Dup Phone',
      email: `different.${runId}@example.com`,
      phone: `+91${basePhone}`,
      password,
    })
    assert.equal(dupPhone.status, 409)
  })

  await t.test('4. Resend cooldown, anti-enumeration, wrong OTP, 5-attempt lockout, and expired OTP checks', async () => {
    // Immediate resend hits 60s cooldown (429)
    const cooldown = await request(app).post('/api/v1/auth/signup/resend-otp').send({ email: baseEmail })
    assert.equal(cooldown.status, 429)

    // Unknown or already-active email returns generic 200 (anti-enumeration)
    const beforeCount = sendCount
    const unknownResend = await request(app)
      .post('/api/v1/auth/signup/resend-otp')
      .send({ email: `nobody.${runId}@example.com` })
    assert.equal(unknownResend.status, 200)
    assert.equal(sendCount, beforeCount)

    const activeResend = await request(app).post('/api/v1/auth/signup/resend-otp').send({ email: legacyEmail })
    assert.equal(activeResend.status, 200)
    assert.equal(activeResend.body.message, unknownResend.body.message)
    assert.equal(sendCount, beforeCount)

    // Wrong OTP x4 -> 400; 5th wrong OTP -> 429 lockout
    for (let i = 1; i <= 4; i += 1) {
      const wrong = await request(app)
        .post('/api/v1/auth/signup/verify-otp')
        .send({ email: baseEmail, otp: '000000' })
      assert.equal(wrong.status, 400)
      assert.equal(wrong.body.message, 'Invalid or expired verification code.')
    }
    const fifth = await request(app)
      .post('/api/v1/auth/signup/verify-otp')
      .send({ email: baseEmail, otp: '000000' })
    assert.equal(fifth.status, 429)

    // Even valid OTP is blocked once attempts >= 5
    const afterLock = await request(app)
      .post('/api/v1/auth/signup/verify-otp')
      .send({ email: baseEmail, otp: capturedOtp })
    assert.equal(afterLock.status, 429)

    // Expired OTP is rejected cleanly after cooldown + resend
    await User.updateOne(
      { email: baseEmail },
      { $set: { 'signupOtp.lastSentAt': new Date(Date.now() - 65_000) } }
    )
    const resent = await request(app).post('/api/v1/auth/signup/resend-otp').send({ email: baseEmail })
    assert.equal(resent.status, 200)
    assert.equal(resent.body.message, unknownResend.body.message)
    assert.match(String(capturedOtp), /^\d{6}$/)

    await User.updateOne(
      { email: baseEmail },
      { $set: { 'signupOtp.expiresAt': new Date(Date.now() - 10_000) } }
    )
    const expiredVerify = await request(app)
      .post('/api/v1/auth/signup/verify-otp')
      .send({ email: baseEmail, otp: capturedOtp })
    assert.equal(expiredVerify.status, 400)
    assert.ok(expiredVerify.body.message.toLowerCase().includes('expired'))
  })

  await t.test('5. Valid OTP activates account, is single-use, and unlocks login; legacy users remain active', async () => {
    await User.updateOne(
      { email: baseEmail },
      {
        $set: {
          'signupOtp.expiresAt': new Date(Date.now() + 10 * 60_000),
          'signupOtp.attempts': 0,
          'signupOtp.used': false,
        },
      }
    )

    const verified = await request(app)
      .post('/api/v1/auth/signup/verify-otp')
      .send({ email: baseEmail, otp: capturedOtp })
    assert.equal(verified.status, 200)
    assert.equal(verified.body.user.isActive, true)
    assert.equal(verified.body.user.verificationStatus, 'VERIFIED')
    assert.equal(verified.body.user.emailVerified, true)

    // Replay same OTP fails
    const replay = await request(app)
      .post('/api/v1/auth/signup/verify-otp')
      .send({ email: baseEmail, otp: capturedOtp })
    assert.equal(replay.status, 400)

    // Login succeeds now
    const loginRes = await request(app).post('/api/v1/auth/login').send({ email: baseEmail, password })
    assert.equal(loginRes.status, 200)
    const sessionCookie = (loginRes.headers['set-cookie'] || []).find((c) => c.startsWith('ghoomi_session='))
    assert.ok(sessionCookie)

    // Legacy user without explicit verificationStatus defaults to VERIFIED and is not forced to verify
    const legacyDoc = await User.findOne({ email: legacyEmail }).lean()
    assert.equal(legacyDoc.verificationStatus, 'VERIFIED')
  })

  await t.test('6. Verified Google identity completes matching PENDING_EMAIL local registration without overwriting passwordHash', async () => {
    env.googleOAuth.clientId = 'test-google-client-id.apps.googleusercontent.com'
    env.googleOAuth.clientSecret = 'test-google-client-secret-value'
    env.googleOAuth.redirectUri = 'http://localhost:5000/api/v1/auth/oauth/google/callback'
    env.googleOAuth.frontendRedirectUri = 'http://localhost:3000/login'

    const reg = await request(app).post('/api/v1/auth/register').send({
      name: 'Pending Google User',
      email: pendingOAuthEmail,
      phone: pendingOAuthPhone,
      password,
    })
    assert.equal(reg.status, 201)

    const beforeDoc = await User.findOne({ email: pendingOAuthEmail }).select('+passwordHash').lean()
    assert.equal(beforeDoc.verificationStatus, 'PENDING_EMAIL')
    assert.equal(beforeDoc.isActive, false)

    setOAuthFetchForTests(async (url) => {
      if (String(url).includes('oauth2.googleapis.com/token')) {
        return {
          ok: true,
          status: 200,
          async json() {
            return { access_token: `access-pending-${runId}` }
          },
        }
      }
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            sub: `sub-pending-${runId}`,
            email: pendingOAuthEmail,
            email_verified: true,
            name: 'Pending Google User',
          }
        },
      }
    })

    const startRes = await request(app).post('/api/v1/auth/oauth/google/start').send({ intent: 'sign_in' })
    const state = new URL(startRes.body.authorizationUrl).searchParams.get('state')
    const stateCookie = startRes.headers['set-cookie'].find((c) => c.startsWith('ghoomi_oauth_state=')).split(';')[0]

    const cb = await request(app)
      .get('/api/v1/auth/oauth/google/callback')
      .set('Cookie', stateCookie)
      .query({ code: 'code-pending-oauth', state })

    assert.equal(cb.status, 302)
    assert.equal(cb.headers.location, 'http://localhost:3000/login?oauth=success')

    const afterDoc = await User.findOne({ email: pendingOAuthEmail }).select('+passwordHash').lean()
    assert.equal(afterDoc.isActive, true)
    assert.equal(afterDoc.verificationStatus, 'VERIFIED')
    assert.equal(afterDoc.passwordHash, beforeDoc.passwordHash)
    assert.ok(afterDoc.authProviders.includes('google'))
    assert.equal(afterDoc.signupOtp, undefined)

    // Local password login also works now
    const localLogin = await request(app).post('/api/v1/auth/login').send({ email: pendingOAuthEmail, password })
    assert.equal(localLogin.status, 200)
  })
})
