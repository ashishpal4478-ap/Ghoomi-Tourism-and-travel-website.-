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
const {
  isSmsConfigured,
  sendSmsOtp,
  setSmsSenderForTests,
  maskPhone,
  toMsg91Mobile,
} = require('../src/utils/smsProvider')

const hasRealMongo =
  Boolean(env.mongodbUri) &&
  !env.mongodbUri.includes('YOUR_PASSWORD') &&
  !env.mongodbUri.includes('<db_password>')

test('SMS provider abstraction enforces configuration, formats MSG91 mobile, and masks logs safely', async () => {
  const savedSms = { ...env.sms }
  setSmsSenderForTests(null)
  env.sms.provider = 'msg91'
  env.sms.msg91AuthKey = ''
  env.sms.msg91TemplateId = ''

  assert.equal(isSmsConfigured(), false)
  assert.equal(toMsg91Mobile('+919876543210'), '919876543210')
  const masked = maskPhone('+919876543210')
  assert.ok(masked.includes('3210'))
  assert.equal(masked.includes('987654'), false)

  await assert.rejects(
    () => sendSmsOtp({ phone: '+919876543210', otp: '123456', expiryMinutes: 5 }),
    (err) => err && err.code === 'SMS_NOT_CONFIGURED'
  )

  // Verify MSG91 API call rejects cleanly when remote provider returns error
  const originalFetch = global.fetch
  env.sms.msg91AuthKey = 'test-auth-key-value'
  env.sms.msg91TemplateId = 'test-template-id'
  assert.equal(isSmsConfigured(), true)
  global.fetch = async () => ({
    ok: false,
    status: 401,
    async json() {
      return { type: 'error', message: 'Authentication failure' }
    },
  })

  try {
    await assert.rejects(
      () => sendSmsOtp({ phone: '+919876543210', otp: '654321', expiryMinutes: 5 }),
      (err) => err && err.code === 'SMS_DELIVERY_FAILED'
    )
  } finally {
    global.fetch = originalFetch
    Object.assign(env.sms, savedSms)
  }
})

test('Frontend MobileLoginModal, MobileButton, LoginForm, and auth-api wiring are intact', () => {
  const modalSrc = fs.readFileSync(
    path.resolve(__dirname, '../../frontend/src/components/auth/email-login-modal.tsx'),
    'utf8'
  )
  const formPartsSrc = fs.readFileSync(
    path.resolve(__dirname, '../../frontend/src/components/auth/form-parts.tsx'),
    'utf8'
  )
  const loginSrc = fs.readFileSync(
    path.resolve(__dirname, '../../frontend/src/components/auth/login-form.tsx'),
    'utf8'
  )
  const authApiSrc = fs.readFileSync(
    path.resolve(__dirname, '../../frontend/src/services/auth-api.ts'),
    'utf8'
  )

  assert.ok(authApiSrc.includes('/auth/mobile/send-otp'))
  assert.ok(authApiSrc.includes('/auth/mobile/verify-otp'))
  assert.ok(modalSrc.includes('MobileLoginModal'))
  assert.ok(modalSrc.includes('authApi.sendMobileOtp'))
  assert.ok(modalSrc.includes('authApi.verifyMobileOtp'))
  assert.ok(formPartsSrc.includes('MobileButton'))
  assert.ok(loginSrc.includes('MobileButton'))
  assert.ok(loginSrc.includes('MobileLoginModal'))
})

test(
  'Mobile OTP verification, cooldown, lockout, expiry, provider failure rollback, and verified mobile login',
  { skip: !hasRealMongo },
  async (t) => {
    const dbStatus = await connectToDatabase()
    if (!dbStatus.connected) {
      throw new Error(`MongoDB connection required for mobile-otp tests: ${dbStatus.error}`)
    }

    const app = createApp()
    const stamp = Date.now()
    const rawTenDigit = `96${String(stamp).slice(-8)}`
    const e164Phone = `+91${rawTenDigit}`
    const updatedPhone = `+9195${String(stamp).slice(-8)}`
    const userEmail = `mobile.otp.user.${stamp}@example.com`
    const username = `mob_user_${String(stamp).slice(-6)}`
    const pendingEmail = `mobile.otp.pending.${stamp}@example.com`
    const pendingPhone = `+9194${String(stamp).slice(-8)}`
    const missingPhone = `+9193${String(stamp).slice(-8)}`
    const password = 'MobilePass@123'

    const savedMobileFlag = env.mobileLoginEnabled
    const savedSms = { ...env.sms }
    const sentMessages = []
    let failSms = false

    t.after(async () => {
      setSmsSenderForTests(null)
      env.mobileLoginEnabled = savedMobileFlag
      Object.assign(env.sms, savedSms)
      await User.deleteMany({ email: { $in: [userEmail, pendingEmail] } })
      await mongoose.disconnect()
    })

    const passwordHash = await bcrypt.hash(password, 10)
    await User.create([
      {
        name: 'Mobile OTP User',
        username,
        email: userEmail,
        phone: e164Phone,
        phoneVerified: false,
        phoneVerifiedAt: null,
        passwordHash,
        accountType: 'traveller',
        role: 'USER',
        verificationStatus: 'VERIFIED',
        isActive: true,
      },
      {
        name: 'Pending Mobile User',
        email: pendingEmail,
        phone: pendingPhone,
        phoneVerified: false,
        phoneVerifiedAt: null,
        passwordHash,
        accountType: 'traveller',
        role: 'USER',
        verificationStatus: 'PENDING_EMAIL',
        isActive: false,
      },
    ])

    await t.test('0. Blocks mobile OTP login endpoints (403, no session) when MOBILE_LOGIN_ENABLED=false', async () => {
      env.mobileLoginEnabled = false
      setSmsSenderForTests(async ({ phone, otp, expiryMinutes }) => {
        sentMessages.push({ phone, otp, expiryMinutes })
        return { provider: 'msg91', requestId: 'disabled-check' }
      })

      const sendBlocked = await request(app).post('/api/v1/auth/mobile/send-otp').send({ phone: rawTenDigit })
      assert.equal(sendBlocked.status, 403)
      assert.equal(sendBlocked.body.code, 'MOBILE_LOGIN_DISABLED')
      assert.equal(sentMessages.length, 0)

      const verifyBlocked = await request(app)
        .post('/api/v1/auth/mobile/verify-otp')
        .send({ phone: rawTenDigit, otp: '123456' })
      assert.equal(verifyBlocked.status, 403)
      assert.equal(verifyBlocked.body.code, 'MOBILE_LOGIN_DISABLED')
      assert.equal(verifyBlocked.headers['set-cookie'], undefined)
    })

    await t.test('1. Returns 503 when SMS provider credentials are unavailable (never fakes delivery)', async () => {
      env.mobileLoginEnabled = true
      setSmsSenderForTests(null)
      env.sms.msg91AuthKey = ''
      env.sms.msg91TemplateId = ''

      const res = await request(app).post('/api/v1/auth/mobile/send-otp').send({ phone: rawTenDigit })
      assert.equal(res.status, 503)
      assert.equal(res.body.success, false)

      const userDoc = await User.findOne({ email: userEmail }).lean()
      assert.equal(userDoc.mobileOtp, undefined)
    })

    setSmsSenderForTests(async ({ phone, otp, expiryMinutes }) => {
      if (failSms) {
        throw new Error('Provider timeout')
      }
      sentMessages.push({ phone, otp, expiryMinutes })
      return { provider: 'msg91', requestId: `req-${sentMessages.length}` }
    })

    await t.test('2. Anti-enumeration returns 200 without sending SMS for missing or pending accounts', async () => {
      const missingRes = await request(app)
        .post('/api/v1/auth/mobile/send-otp')
        .send({ phone: missingPhone })
      assert.equal(missingRes.status, 200)
      assert.equal(missingRes.body.success, true)

      const pendingRes = await request(app)
        .post('/api/v1/auth/mobile/send-otp')
        .send({ phone: pendingPhone })
      assert.equal(pendingRes.status, 200)
      assert.equal(pendingRes.body.success, true)

      assert.equal(sentMessages.length, 0)
    })

    await t.test('3. SMS provider failure rolls back stored OTP and returns 502', async () => {
      failSms = true
      const failRes = await request(app)
        .post('/api/v1/auth/mobile/send-otp')
        .send({ phone: rawTenDigit })
      failSms = false

      assert.equal(failRes.status, 502)
      assert.equal(failRes.body.success, false)
      assert.equal(failRes.body.message.includes('Provider timeout'), false)

      const doc = await User.findOne({ email: userEmail }).lean()
      assert.equal(doc.mobileOtp, undefined)
    })

    await t.test('4. Unverified mobile + password login is strictly rejected even when MOBILE_LOGIN_ENABLED=true', async () => {
      env.mobileLoginEnabled = true
      const unverifiedRes = await request(app).post('/api/v1/auth/login').send({
        identifier: rawTenDigit,
        password,
      })
      assert.equal(unverifiedRes.status, 403)
      assert.equal(unverifiedRes.body.code, 'PHONE_NOT_VERIFIED')
    })

    let latestOtp = ''
    await t.test('5. Generates hashed 6-digit OTP (5m expiry), normalizes phone, enforces 60s cooldown & max 5 attempts', async () => {
      const sendRes = await request(app)
        .post('/api/v1/auth/mobile/send-otp')
        .send({ phone: rawTenDigit })
      assert.equal(sendRes.status, 200)
      assert.equal(sendRes.body.retryAfterSeconds, 60)
      assert.equal(sentMessages.length, 1)
      assert.equal(sentMessages[0].phone, e164Phone)
      assert.equal(sentMessages[0].expiryMinutes, 5)
      assert.match(sentMessages[0].otp, /^\d{6}$/)
      latestOtp = sentMessages[0].otp

      const userDoc = await User.findOne({ email: userEmail }).select('+mobileOtp.otpHash').lean()
      assert.ok(userDoc.mobileOtp?.otpHash)
      assert.notEqual(userDoc.mobileOtp.otpHash, latestOtp)
      const msUntilExpiry = new Date(userDoc.mobileOtp.expiresAt).getTime() - Date.now()
      assert.ok(msUntilExpiry > 4 * 60_000 && msUntilExpiry <= 5 * 60_000 + 5_000)

      // Resend cooldown within 60s returns 429
      const cooldownRes = await request(app)
        .post('/api/v1/auth/mobile/send-otp')
        .send({ phone: e164Phone })
      assert.equal(cooldownRes.status, 429)
      assert.ok(cooldownRes.body.retryAfterSeconds > 0)

      // 4 incorrect attempts -> 400; 5th incorrect attempt -> 429 lockout
      const wrongOtp = latestOtp === '000000' ? '111111' : '000000'
      for (let i = 0; i < 4; i += 1) {
        const wrong = await request(app)
          .post('/api/v1/auth/mobile/verify-otp')
          .send({ phone: rawTenDigit, otp: wrongOtp })
        assert.equal(wrong.status, 400)
      }
      const fifth = await request(app)
        .post('/api/v1/auth/mobile/verify-otp')
        .send({ phone: rawTenDigit, otp: wrongOtp })
      assert.equal(fifth.status, 429)

      // Locked out even if valid OTP is later supplied before requesting new OTP
      const lockedValid = await request(app)
        .post('/api/v1/auth/mobile/verify-otp')
        .send({ phone: e164Phone, otp: latestOtp })
      assert.equal(lockedValid.status, 429)
    })

    await t.test('6. Rejects expired OTP cleanly', async () => {
      await User.updateOne(
        { email: userEmail },
        {
          $set: {
            mobileOtp: {
              otpHash: await bcrypt.hash('246810', 10),
              expiresAt: new Date(Date.now() - 10_000),
              attempts: 0,
              used: false,
              lastSentAt: new Date(Date.now() - 120_000),
            },
          },
        }
      )

      const expiredRes = await request(app)
        .post('/api/v1/auth/mobile/verify-otp')
        .send({ phone: rawTenDigit, otp: '246810' })
      assert.equal(expiredRes.status, 400)
      assert.ok(expiredRes.body.message.toLowerCase().includes('expired'))
    })

    let sessionCookies = []
    await t.test('7. Valid SMS OTP sets phoneVerified=true, issues session, unlocks mobile login, and phone change resets verification', async () => {
      await User.updateOne(
        { email: userEmail },
        { $set: { 'mobileOtp.lastSentAt': new Date(Date.now() - 65_000) } }
      )

      const resend = await request(app)
        .post('/api/v1/auth/mobile/send-otp')
        .send({ phone: `91${rawTenDigit}` })
      assert.equal(resend.status, 200)
      const freshOtp = sentMessages[sentMessages.length - 1].otp

      const verifyRes = await request(app)
        .post('/api/v1/auth/mobile/verify-otp')
        .send({ phone: rawTenDigit, otp: freshOtp })
      assert.equal(verifyRes.status, 200)
      assert.equal(verifyRes.body.user.phoneVerified, true)
      sessionCookies = verifyRes.headers['set-cookie'] || []
      assert.ok(sessionCookies.some((c) => c.startsWith('ghoomi_session=') && c.includes('HttpOnly')))

      // Single-use OTP replay rejected
      const replayRes = await request(app)
        .post('/api/v1/auth/mobile/verify-otp')
        .send({ phone: e164Phone, otp: freshOtp })
      assert.equal(replayRes.status, 400)

      // Verified mobile + password login now succeeds
      env.mobileLoginEnabled = true
      const mobilePasswordLogin = await request(app).post('/api/v1/auth/login').send({
        identifier: rawTenDigit,
        password,
      })
      assert.equal(mobilePasswordLogin.status, 200)
      assert.equal(mobilePasswordLogin.body.user.phoneVerified, true)

      // Email and username logins remain unaffected
      const emailLogin = await request(app).post('/api/v1/auth/login').send({
        identifier: userEmail,
        password,
      })
      assert.equal(emailLogin.status, 200)

      const usernameLogin = await request(app).post('/api/v1/auth/login').send({
        identifier: username.toUpperCase(),
        password,
      })
      assert.equal(usernameLogin.status, 200)

      // Changing phone number resets verification and invalidates stored mobileOtp
      const xsrfToken = (sessionCookies.find((c) => c.startsWith('XSRF-TOKEN=')) || '')
        .split(';')[0]
        .split('=')[1] || ''
      const profileRes = await request(app)
        .put('/api/v1/users/profile')
        .set('Cookie', sessionCookies)
        .set('X-XSRF-TOKEN', xsrfToken)
        .send({ phone: updatedPhone })
      assert.equal(profileRes.status, 200)
      assert.equal(profileRes.body.user.phoneVerified, false)

      const afterChangeMobileLogin = await request(app).post('/api/v1/auth/login').send({
        identifier: updatedPhone,
        password,
      })
      assert.equal(afterChangeMobileLogin.status, 403)
      assert.equal(afterChangeMobileLogin.body.code, 'PHONE_NOT_VERIFIED')
    })
  }
)
