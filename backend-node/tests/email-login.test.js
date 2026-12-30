const fs = require('fs')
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
const User = require('../src/models/User')
const { setMailTransporterForTests } = require('../src/utils/mailer')

const hasRealMongo =
  Boolean(env.mongodbUri) &&
  !env.mongodbUri.includes('YOUR_PASSWORD') &&
  !env.mongodbUri.includes('<db_password>')

test('Frontend EmailLoginModal, OAuth popup hook, and auth-api endpoints are safely wired', () => {
  const modalSrc = fs.readFileSync(
    path.resolve(__dirname, '../../frontend/src/components/auth/email-login-modal.tsx'),
    'utf8'
  )
  const popupHookSrc = fs.readFileSync(
    path.resolve(__dirname, '../../frontend/src/components/auth/use-google-auth.ts'),
    'utf8'
  )
  const loginFormSrc = fs.readFileSync(
    path.resolve(__dirname, '../../frontend/src/components/auth/login-form.tsx'),
    'utf8'
  )
  const completePageSrc = fs.readFileSync(
    path.resolve(__dirname, '../../frontend/src/app/oauth/complete/page.tsx'),
    'utf8'
  )
  const authApiSrc = fs.readFileSync(
    path.resolve(__dirname, '../../frontend/src/services/auth-api.ts'),
    'utf8'
  )

  assert.ok(authApiSrc.includes('/auth/email/send-otp'))
  assert.ok(authApiSrc.includes('/auth/email/verify-otp'))
  assert.ok(modalSrc.includes('authApi.sendLoginOtp'))
  assert.ok(modalSrc.includes('authApi.verifyLoginOtp'))
  assert.ok(modalSrc.includes('authApi.me()'))
  assert.ok(loginFormSrc.includes('getPostLoginRoute('))
  assert.ok(popupHookSrc.includes('authApi.startGoogleAuth()'))
  assert.ok(completePageSrc.includes('GHOOMI_GOOGLE_AUTH'))
})

test(
  'Passwordless Email Login OTP: send, cooldown, anti-enum, expiry, lockout, and session login',
  { skip: !hasRealMongo },
  async (t) => {
    const dbStatus = await connectToDatabase()
    if (!dbStatus.connected) {
      throw new Error(`MongoDB connection required for email-login tests: ${dbStatus.error}`)
    }

    const app = createApp()
    const stamp = Date.now()
    const activeEmail = `emaillogin.active.${stamp}@example.com`
    const pendingEmail = `emaillogin.pending.${stamp}@example.com`
    const missingEmail = `emaillogin.missing.${stamp}@example.com`
    const activePhone = `98${String(stamp).slice(-8)}`
    const pendingPhone = `97${String(stamp).slice(-8)}`

    const sentEmails = []
    let failSmtp = false

    setMailTransporterForTests({
      async sendMail(mailOptions) {
        if (failSmtp) {
          throw new Error('Mock SMTP outage')
        }
        sentEmails.push(mailOptions)
        return { messageId: `msg-${sentEmails.length}` }
      },
    })

    t.after(async () => {
      setMailTransporterForTests(null)
      await User.deleteMany({ email: { $in: [activeEmail, pendingEmail] } })
      await mongoose.disconnect()
    })

    const passwordHash = await bcrypt.hash('TravelPass@123', 10)
    await User.create([
      {
        name: 'Email Login User',
        email: activeEmail,
        phone: `+91${activePhone}`,
        passwordHash,
        accountType: 'traveller',
        role: 'USER',
        verificationStatus: 'VERIFIED',
        isActive: true,
      },
      {
        name: 'Pending Signup User',
        email: pendingEmail,
        phone: `+91${pendingPhone}`,
        passwordHash,
        accountType: 'traveller',
        role: 'USER',
        verificationStatus: 'PENDING_EMAIL',
        isActive: false,
      },
    ])

    await t.test('1. Anti-enumeration returns 200 without sending OTP for missing or pending accounts', async () => {
      const missingRes = await request(app)
        .post('/api/v1/auth/email/send-otp')
        .send({ email: missingEmail })
      assert.equal(missingRes.status, 200)
      assert.equal(missingRes.body.success, true)

      const pendingRes = await request(app)
        .post('/api/v1/auth/email/send-otp')
        .send({ email: pendingEmail })
      assert.equal(pendingRes.status, 200)
      assert.equal(pendingRes.body.success, true)

      assert.equal(sentEmails.length, 0)
    })

    await t.test('2. SMTP failure rolls back emailLoginOtp and returns 502 without leaking details', async () => {
      failSmtp = true
      const res = await request(app)
        .post('/api/v1/auth/email/send-otp')
        .send({ email: activeEmail })
      failSmtp = false

      assert.equal(res.status, 502)
      assert.equal(res.body.success, false)
      assert.equal(res.body.message.includes('Mock SMTP'), false)

      const doc = await User.findOne({ email: activeEmail }).lean()
      assert.equal(doc.emailLoginOtp, undefined)
    })

    await t.test('3. Send OTP succeeds, enforces 60s cooldown, handles wrong attempts, and logs in cleanly', async () => {
      const sendRes = await request(app)
        .post('/api/v1/auth/email/send-otp')
        .send({ email: activeEmail })
      assert.equal(sendRes.status, 200)
      assert.equal(sendRes.body.retryAfterSeconds, 60)
      assert.equal(sentEmails.length, 1)

      const match = sentEmails[0].text.match(/\b(\d{6})\b/)
      assert.ok(match, '6-digit OTP should be included in email body')
      const otp = match[1]

      const cooldownRes = await request(app)
        .post('/api/v1/auth/email/send-otp')
        .send({ email: activeEmail })
      assert.equal(cooldownRes.status, 429)
      assert.ok(cooldownRes.body.retryAfterSeconds > 0)

      const wrongOtp = otp === '000000' ? '111111' : '000000'
      const wrongRes = await request(app)
        .post('/api/v1/auth/email/verify-otp')
        .send({ email: activeEmail, otp: wrongOtp })
      assert.equal(wrongRes.status, 400)

      const verifyRes = await request(app)
        .post('/api/v1/auth/email/verify-otp')
        .send({ email: activeEmail, otp })
      assert.equal(verifyRes.status, 200)
      assert.equal(verifyRes.body.success, true)
      assert.equal(verifyRes.body.user.email, activeEmail)
      const sessionCookies = verifyRes.headers['set-cookie'] || []
      assert.ok(sessionCookies.some((c) => c.startsWith('ghoomi_session=') && c.includes('HttpOnly')))

      const meRes = await request(app).get('/api/v1/auth/me').set('Cookie', sessionCookies)
      assert.equal(meRes.status, 200)
      assert.equal(meRes.body.user.email, activeEmail)

      // Replay of single-use OTP fails
      const replayRes = await request(app)
        .post('/api/v1/auth/email/verify-otp')
        .send({ email: activeEmail, otp })
      assert.equal(replayRes.status, 400)

      // Logout revokes session
      const xsrfToken = (sessionCookies.find((c) => c.startsWith('XSRF-TOKEN=')) || '')
        .split(';')[0]
        .split('=')[1] || ''
      const logoutRes = await request(app)
        .post('/api/v1/auth/logout')
        .set('Cookie', sessionCookies)
        .set('X-XSRF-TOKEN', xsrfToken)
        .send({})
      assert.equal(logoutRes.status, 200)
      const staleMe = await request(app).get('/api/v1/auth/me').set('Cookie', sessionCookies)
      assert.equal(staleMe.status, 401)
    })

    await t.test('4. Rejects expired OTP and locks after 5 invalid attempts', async () => {
      await User.updateOne(
        { email: activeEmail },
        {
          $set: {
            emailLoginOtp: {
              otpHash: await bcrypt.hash('246810', 10),
              expiresAt: new Date(Date.now() - 60_000),
              attempts: 0,
              used: false,
              lastSentAt: new Date(Date.now() - 120_000),
            },
          },
        }
      )

      const expiredRes = await request(app)
        .post('/api/v1/auth/email/verify-otp')
        .send({ email: activeEmail, otp: '246810' })
      assert.equal(expiredRes.status, 400)
      assert.ok(expiredRes.body.message.toLowerCase().includes('expired'))

      await User.updateOne(
        { email: activeEmail },
        {
          $set: {
            emailLoginOtp: {
              otpHash: await bcrypt.hash('135791', 10),
              expiresAt: new Date(Date.now() + 300_000),
              attempts: 0,
              used: false,
              lastSentAt: new Date(Date.now() - 120_000),
            },
          },
        }
      )

      for (let i = 0; i < 4; i++) {
        const failAttempt = await request(app)
          .post('/api/v1/auth/email/verify-otp')
          .send({ email: activeEmail, otp: '999999' })
        assert.equal(failAttempt.status, 400)
      }

      const fifthAttempt = await request(app)
        .post('/api/v1/auth/email/verify-otp')
        .send({ email: activeEmail, otp: '999999' })
      assert.equal(fifthAttempt.status, 429)

      const blockedValid = await request(app)
        .post('/api/v1/auth/email/verify-otp')
        .send({ email: activeEmail, otp: '135791' })
      assert.equal(blockedValid.status, 429)
    })
  }
)
