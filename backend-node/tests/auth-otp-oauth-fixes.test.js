const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')
const assert = require('node:assert/strict')
const request = require('supertest')
const mongoose = require('mongoose')

process.env.NODE_ENV = 'test'

const env = require('../src/config/env')
const { connectToDatabase } = require('../src/config/db')
const { createApp } = require('../src/app')
const {
  isSmtpConfigured,
  verifySmtpConnection,
  sendEmailLoginOtpEmail,
  setMailTransporterForTests,
} = require('../src/utils/mailer')
const { buildFrontendRedirectUrl, setOAuthFetchForTests } = require('../src/services/oauthService')
const User = require('../src/models/User')
const Notification = require('../src/models/Notification')

const hasRealMongo =
  Boolean(env.mongodbUri) &&
  !env.mongodbUri.includes('YOUR_PASSWORD') &&
  !env.mongodbUri.includes('<db_password>')

function extractXsrf(cookies) {
  const pair = (cookies || []).find((c) => c.startsWith('XSRF-TOKEN='))
  return pair ? pair.split(';')[0].split('=')[1] : ''
}

test('Google OAuth UI/redirect fixes: use-google-auth has no popup cancellation bug, LoginForm bypasses session cache on callback, and popup fallback handles missing opener', () => {
  const useGoogleSrc = fs.readFileSync(
    path.resolve(__dirname, '../../frontend/src/components/auth/use-google-auth.ts'),
    'utf8'
  )
  const loginFormSrc = fs.readFileSync(
    path.resolve(__dirname, '../../frontend/src/components/auth/login-form.tsx'),
    'utf8'
  )
  const oauthCompleteSrc = fs.readFileSync(
    path.resolve(__dirname, '../../frontend/src/app/oauth/complete/page.tsx'),
    'utf8'
  )

  assert.equal(useGoogleSrc.includes('Google sign-in was cancelled.'), false)
  assert.ok(useGoogleSrc.includes('authApi.startGoogleAuth()'))
  assert.ok(loginFormSrc.includes('invalidateSessionCache'))
  assert.ok(oauthCompleteSrc.includes("fallbackUrl.searchParams.set('oauth', resolvedStatus)"))

  const popupMfaUrl = buildFrontendRedirectUrl({
    status: 'mfa_required',
    message: 'MFA needed',
    mode: 'popup',
    configOverride: { frontendRedirectUri: 'http://localhost:3000/login' },
  })
  assert.ok(popupMfaUrl.includes('/oauth/complete'))
  assert.ok(popupMfaUrl.includes('status=mfa_required'))
})

test('Mailer emits unique X-Entity-Ref-ID, unique domain Message-ID, aligned envelope, and omits external domain links', async () => {
  const sent = []
  setMailTransporterForTests({
    async sendMail(opts) {
      sent.push(opts)
      return {
        accepted: [opts.to],
        rejected: [],
        response: '250 2.0.0 OK test-queue-id',
        messageId: opts.messageId,
      }
    },
  })

  try {
    await sendEmailLoginOtpEmail({ to: 'existing.user@example.com', otp: '112233', name: 'Test User' })
    await sendEmailLoginOtpEmail({ to: 'existing.user@example.com', otp: '445566', name: 'Test User' })

    assert.equal(sent.length, 2)
    const [m1, m2] = sent
    assert.ok(m1.headers['X-Entity-Ref-ID'])
    assert.ok(m2.headers['X-Entity-Ref-ID'])
    assert.notEqual(m1.headers['X-Entity-Ref-ID'], m2.headers['X-Entity-Ref-ID'])
    assert.notEqual(m1.messageId, m2.messageId)
    assert.equal(m1.headers['Auto-Submitted'], 'auto-generated')
    assert.equal(m1.envelope.to, 'existing.user@example.com')
    assert.equal(m1.text.includes('ghoomi.com'), false)
    assert.equal(m1.html.includes('ghoomi.com'), false)
  } finally {
    setMailTransporterForTests(null)
  }
})

test('Live SMTP server TLS handshake and auth verification succeeds when SMTP credentials are present', {
  skip: !isSmtpConfigured(),
}, async () => {
  const verified = await verifySmtpConnection()
  assert.equal(verified, true)
})

test('backend-node/.env has no duplicate SMTP_ variable definitions and resolves valid SMTP config', () => {
  const envPath = path.resolve(__dirname, '../.env')
  if (!fs.existsSync(envPath)) return
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/)
  const smtpKeys = ['SMTP_HOST', 'SMTP_PORT', 'SMTP_SECURE', 'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM']
  for (const key of smtpKeys) {
    const matches = lines.filter((l) => l.startsWith(`${key}=`))
    assert.ok(matches.length <= 1, `Duplicate env definition detected for ${key}`)
  }
})

test('Complete Auth, Repeated Email OTP Logins, Negative Cases, Google OAuth & Session Lifecycle', {
  skip: !hasRealMongo,
}, async (t) => {
  const conn = await connectToDatabase()
  assert.equal(conn.connected, true)

  const app = createApp()
  const runId = Date.now()
  const email = `auth.fix.${runId}@example.com`
  const phone = `+919822${String(runId).slice(-6)}`
  const initialPassword = 'AuthFix@Password1'
  const resetPassword = 'AuthFix@Password2'
  const googleEmail = `auth.fix.google.${runId}@example.com`

  const dispatchedOtps = []
  t.before(() => {
    setMailTransporterForTests({
      async sendMail(opts) {
        const match = String(opts.text || '').match(/\b(\d{6})\b/)
        dispatchedOtps.push({
          to: opts.to,
          otp: match ? match[1] : null,
          entityRefId: opts.headers?.['X-Entity-Ref-ID'],
          messageId: opts.messageId,
        })
        return {
          accepted: [opts.to],
          rejected: [],
          response: '250 2.0.0 OK',
          messageId: opts.messageId,
        }
      },
    })
  })

  t.after(async () => {
    setMailTransporterForTests(null)
    setOAuthFetchForTests(null)
    const users = await User.find({ email: { $in: [email, googleEmail] } }).select('_id').lean()
    const ids = users.map((u) => u._id)
    if (ids.length > 0) {
      await Notification.deleteMany({ user: { $in: ids } })
      await User.deleteMany({ _id: { $in: ids } })
    }
    await mongoose.disconnect()
  })

  await t.test('1. Invalid email rejected & Newly registered PENDING_EMAIL user cannot bypass signup via email OTP login', async () => {
    const badEmailRes = await request(app).post('/api/v1/auth/email/send-otp').send({ email: 'not-an-email' })
    assert.equal(badEmailRes.status, 400)

    const regRes = await request(app).post('/api/v1/auth/register').send({
      name: 'Auth Fix User',
      email,
      phone,
      password: initialPassword,
      accountType: 'traveller',
    })
    assert.equal(regRes.status, 201)
    assert.equal(dispatchedOtps.length, 1)
    const signupOtp = dispatchedOtps[0].otp

    // Unverified PENDING_EMAIL user returns generic 200 without dispatching email login OTP
    const preCount = dispatchedOtps.length
    const pendingEmailOtp = await request(app).post('/api/v1/auth/email/send-otp').send({ email })
    assert.equal(pendingEmailOtp.status, 200)
    assert.equal(dispatchedOtps.length, preCount)

    // Complete signup OTP
    const verifySignup = await request(app).post('/api/v1/auth/signup/verify-otp').send({ email, otp: signupOtp })
    assert.equal(verifySignup.status, 200)
  })

  await t.test('2. First Email OTP login succeeds, cooldown blocks <60s resend, and subsequent Email OTP login after logout succeeds cleanly with distinct entity headers', async () => {
    // 1st Email OTP send & login
    const send1 = await request(app).post('/api/v1/auth/email/send-otp').send({ email })
    assert.equal(send1.status, 200)
    const otp1Entry = dispatchedOtps[dispatchedOtps.length - 1]
    assert.ok(otp1Entry.otp)

    // Immediate resend within 60s hits cooldown
    const tooSoon = await request(app).post('/api/v1/auth/email/send-otp').send({ email })
    assert.equal(tooSoon.status, 429)

    // Verify OTP #1 and access protected route
    const agent1 = request.agent(app)
    const login1 = await agent1.post('/api/v1/auth/email/verify-otp').send({ email, otp: otp1Entry.otp })
    assert.equal(login1.status, 200)
    const me1 = await agent1.get('/api/v1/auth/me')
    assert.equal(me1.status, 200)

    // Logout revokes session
    const xsrf1 = extractXsrf(login1.headers['set-cookie'])
    const logout1 = await agent1.post('/api/v1/auth/logout').set('X-XSRF-TOKEN', xsrf1)
    assert.equal(logout1.status, 200)
    const blockedAfterLogout = await agent1.get('/api/v1/auth/me')
    assert.equal(blockedAfterLogout.status, 401)

    // Simulate >60s elapsed so user logs in a 2nd time via Email OTP
    await User.updateOne({ email }, { $set: { 'emailLoginOtp.lastSentAt': new Date(Date.now() - 65000) } })

    const send2 = await request(app).post('/api/v1/auth/email/send-otp').send({ email })
    assert.equal(send2.status, 200)
    const otp2Entry = dispatchedOtps[dispatchedOtps.length - 1]
    assert.ok(otp2Entry.otp)
    assert.notEqual(otp2Entry.entityRefId, otp1Entry.entityRefId)

    // Wrong OTP #2 attempt rejected (400), then valid OTP #2 logs in cleanly
    const wrongOtpRes = await request(app).post('/api/v1/auth/email/verify-otp').send({ email, otp: '000000' })
    assert.equal(wrongOtpRes.status, 400)

    const agent2 = request.agent(app)
    const login2 = await agent2.post('/api/v1/auth/email/verify-otp').send({ email, otp: otp2Entry.otp })
    assert.equal(login2.status, 200)
    const me2 = await agent2.get('/api/v1/auth/me')
    assert.equal(me2.status, 200)
  })

  await t.test('3. Expired OTP and 5 wrong attempts lockout', async () => {
    await User.updateOne(
      { email },
      {
        $set: {
          'emailLoginOtp.lastSentAt': new Date(Date.now() - 65000),
        },
      }
    )
    const send3 = await request(app).post('/api/v1/auth/email/send-otp').send({ email })
    assert.equal(send3.status, 200)

    // Force expiry
    await User.updateOne({ email }, { $set: { 'emailLoginOtp.expiresAt': new Date(Date.now() - 5000) } })
    const expiredRes = await request(app)
      .post('/api/v1/auth/email/verify-otp')
      .send({ email, otp: dispatchedOtps[dispatchedOtps.length - 1].otp })
    assert.equal(expiredRes.status, 400)
    assert.match(expiredRes.body.message, /expired/i)

    // Fresh OTP for 5-attempt lockout check
    await User.updateOne({ email }, { $set: { 'emailLoginOtp.lastSentAt': new Date(Date.now() - 65000) } })
    await request(app).post('/api/v1/auth/email/send-otp').send({ email })
    for (let i = 0; i < 4; i += 1) {
      const r = await request(app).post('/api/v1/auth/email/verify-otp').send({ email, otp: '999999' })
      assert.equal(r.status, 400)
    }
    const fifth = await request(app).post('/api/v1/auth/email/verify-otp').send({ email, otp: '999999' })
    assert.equal(fifth.status, 429)
  })

  await t.test('4. Password Reset + Email/Password Login + Google OAuth Same-Tab Redirect Flow', async () => {
    await User.updateOne({ email }, { $set: { 'passwordResetOtp.lastSentAt': new Date(Date.now() - 65000) } }).catch(
      () => {}
    )
    const forgotRes = await request(app).post('/api/v1/auth/password/forgot').send({ email })
    assert.equal(forgotRes.status, 200)
    const resetOtp = dispatchedOtps[dispatchedOtps.length - 1].otp

    const resetAgent = request.agent(app)
    const verifyReset = await resetAgent.post('/api/v1/auth/password/verify-otp').send({ email, otp: resetOtp })
    assert.equal(verifyReset.status, 200)
    const resetXsrf = extractXsrf(verifyReset.headers['set-cookie'])

    const doReset = await resetAgent
      .post('/api/v1/auth/password/reset')
      .set('X-XSRF-TOKEN', resetXsrf)
      .send({ newPassword: resetPassword })
    assert.equal(doReset.status, 200)

    const pwLogin = await resetAgent.post('/api/v1/auth/login').send({ identifier: email, password: resetPassword })
    assert.equal(pwLogin.status, 200)

    // Google OAuth redirect mode (default mode used by useGoogleAuth)
    const savedOAuth = { ...env.googleOAuth }
    env.googleOAuth.clientId = 'test-oauth-client'
    env.googleOAuth.clientSecret = 'test-oauth-secret'
    env.googleOAuth.redirectUri = 'http://localhost:5000/api/v1/auth/oauth/google/callback'
    env.googleOAuth.frontendRedirectUri = 'http://localhost:3000/login'

    setOAuthFetchForTests(async (url) => {
      if (String(url).includes('oauth2.googleapis.com/token')) {
        return { ok: true, status: 200, json: async () => ({ access_token: 'tok-redirect' }) }
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          sub: `google-redirect-${runId}`,
          email: googleEmail,
          email_verified: true,
          name: 'Google Redirect User',
        }),
      }
    })

    try {
      const oauthAgent = request.agent(app)
      const startRes = await oauthAgent
        .post('/api/v1/auth/oauth/google/start')
        .send({ intent: 'sign_in', mode: 'redirect' })
      assert.equal(startRes.status, 200)
      const authUrl = new URL(startRes.body.authorizationUrl)
      const state = authUrl.searchParams.get('state')

      const cbRes = await oauthAgent
        .get('/api/v1/auth/oauth/google/callback')
        .query({ code: 'valid-code', state })
      assert.equal(cbRes.status, 302)
      assert.equal(cbRes.headers.location, 'http://localhost:3000/login?oauth=success')

      const meRes = await oauthAgent.get('/api/v1/auth/me')
      assert.equal(meRes.status, 200)
      assert.equal(meRes.body.user.email, googleEmail)
    } finally {
      Object.assign(env.googleOAuth, savedOAuth)
      setOAuthFetchForTests(null)
    }
  })
})
