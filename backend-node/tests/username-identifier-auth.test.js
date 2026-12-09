const fs = require('fs')
const path = require('path')
const test = require('node:test')
const assert = require('node:assert/strict')
const request = require('supertest')
const express = require('express')
const mongoose = require('mongoose')

process.env.NODE_ENV = 'test'

const env = require('../src/config/env')
const { connectToDatabase } = require('../src/config/db')
const { createApp } = require('../src/app')
const { createRateLimiters } = require('../src/middleware/rateLimiters')
const { setMailTransporterForTests } = require('../src/utils/mailer')
const {
  normalizeUsername,
  usernameValidationError,
  classifyLoginIdentifier,
} = require('../src/utils/normalize')
const User = require('../src/models/User')
const Notification = require('../src/models/Notification')

const hasRealMongo =
  Boolean(env.mongodbUri) &&
  !env.mongodbUri.includes('YOUR_PASSWORD') &&
  !env.mongodbUri.includes('<db_password>')

test('Username normalization, validation, and login identifier classification', () => {
  assert.equal(normalizeUsername('  Travel.Buddy_01  '), 'travel.buddy_01')
  assert.equal(usernameValidationError('travel.buddy_01'), null)
  assert.ok(usernameValidationError('abc'))
  assert.ok(usernameValidationError('a'.repeat(21)))
  assert.ok(usernameValidationError('bad user'))
  assert.ok(usernameValidationError('bad@user'))
  assert.ok(usernameValidationError('9876543210'))

  assert.deepEqual(classifyLoginIdentifier(' User@Example.COM '), {
    type: 'email',
    value: 'user@example.com',
  })
  assert.deepEqual(classifyLoginIdentifier(' 9876543210 '), {
    type: 'phone',
    value: '+919876543210',
  })
  assert.deepEqual(classifyLoginIdentifier('+91 98765-43210'), {
    type: 'phone',
    value: '+919876543210',
  })
  assert.deepEqual(classifyLoginIdentifier('  Ghoomi.User_99 '), {
    type: 'username',
    value: 'ghoomi.user_99',
  })
  assert.deepEqual(classifyLoginIdentifier('bad!name'), { type: 'invalid' })
  assert.deepEqual(classifyLoginIdentifier('bad@@email.com'), { type: 'invalid' })
  assert.equal(env.mobileLoginEnabled, false)
})

test('Rate limiter throttles repeated identifier login and username check requests (429)', async () => {
  const { authLimiter } = createRateLimiters({ authMax: 3 })
  const limitedApp = express()
  limitedApp.use(express.json())
  limitedApp.get('/api/v1/auth/username/check', authLimiter, (_req, res) => res.json({ success: true }))
  limitedApp.post('/api/v1/auth/login', authLimiter, (_req, res) => res.status(401).json({ success: false }))

  for (let i = 0; i < 3; i += 1) {
    const res = await request(limitedApp)
      .post('/api/v1/auth/login')
      .send({ identifier: 'unknown_user', password: 'WrongPassword@1' })
    assert.equal(res.status, 401)
  }

  const throttled = await request(limitedApp)
    .get('/api/v1/auth/username/check?username=valid_user')
  assert.equal(throttled.status, 429)
  assert.equal(throttled.body.success, false)
})

test('Frontend login/signup preserves Variation 3 UI, OTP signup, OAuth, CSRF, and username support', () => {
  const loginSrc = fs.readFileSync(
    path.resolve(__dirname, '../../frontend/src/components/auth/login-form.tsx'),
    'utf8'
  )
  const signupSrc = fs.readFileSync(
    path.resolve(__dirname, '../../frontend/src/components/auth/signup-form.tsx'),
    'utf8'
  )
  const authApiSrc = fs.readFileSync(
    path.resolve(__dirname, '../../frontend/src/services/auth-api.ts'),
    'utf8'
  )
  const globalsSrc = fs.readFileSync(
    path.resolve(__dirname, '../../frontend/src/app/globals.css'),
    'utf8'
  )

  assert.ok(loginSrc.includes('ghoomi-login-glass'))
  assert.ok(loginSrc.includes('loginIdentifierError'))
  assert.ok(loginSrc.includes('normalizeLoginIdentifier'))
  assert.ok(loginSrc.includes('EMAIL_NOT_VERIFIED'))
  assert.ok(loginSrc.includes('getPostLoginRoute('))
  assert.ok(loginSrc.includes('startGoogleAuth()'))
  assert.ok(globalsSrc.includes('.ghoomi-login-glass::before'))

  assert.ok(signupSrc.includes('usernameError'))
  assert.ok(signupSrc.includes('checkUsernameAvailability'))
  assert.ok(signupSrc.includes('PasswordStrength'))
  assert.ok(signupSrc.includes('GoogleButton'))
  assert.ok(signupSrc.includes('/verify-otp?mode=signup'))

  assert.ok(authApiSrc.includes('X-XSRF-TOKEN'))
  assert.ok(authApiSrc.includes('verifySignupOtp'))
  assert.ok(authApiSrc.includes('/auth/username/check'))
})

test(
  'Username registration, multi-identifier login, phone verification guard, and security edge cases',
  { skip: !hasRealMongo },
  async (t) => {
    const stamp = Date.now()
    const suffix = String(stamp).slice(-7)
    const primaryUsername = `ghoomi.u_${suffix}`
    const emailA = `id.user.a.${stamp}@example.com`
    const phoneA = `94${String(stamp).slice(-8)}`
    const updatedPhoneA = `93${String(stamp).slice(-8)}`
    const emailB = `id.user.b.${stamp}@example.com`
    const phoneB = `92${String(stamp).slice(-8)}`
    const emailNoUsername1 = `id.nouser1.${stamp}@example.com`
    const phoneNoUsername1 = `91${String(stamp).slice(-8)}`
    const emailNoUsername2 = `id.nouser2.${stamp}@example.com`
    const phoneNoUsername2 = `90${String(stamp).slice(-8)}`
    const password = 'Ghoomi@2026!'
    const savedMobileFlag = env.mobileLoginEnabled

    let app
    let lastOtp = null

    t.before(async () => {
      const conn = await connectToDatabase()
      assert.equal(conn.connected, true, `Expected MongoDB connection: ${conn.error}`)
      app = createApp()
      setMailTransporterForTests({
        async sendMail(opts) {
          const match = String(opts.text || '').match(/\b(\d{6})\b/)
          lastOtp = match ? match[1] : null
          return { messageId: `uid-test-${Date.now()}` }
        },
      })
    })

    t.after(async () => {
      env.mobileLoginEnabled = savedMobileFlag
      setMailTransporterForTests(null)
      if (mongoose.connection.readyState === 1) {
        const users = await User.find({
          email: { $in: [emailA, emailB, emailNoUsername1, emailNoUsername2] },
        })
          .select('_id')
          .lean()
        const ids = users.map((u) => u._id)
        if (ids.length > 0) {
          await Notification.deleteMany({ user: { $in: ids } })
        }
        await User.deleteMany({
          email: { $in: [emailA, emailB, emailNoUsername1, emailNoUsername2] },
        })
        await mongoose.disconnect()
      }
    })

    await t.test('1. Username availability & invalid format checks', async () => {
      const badCheck = await request(app).get('/api/v1/auth/username/check?username=ab')
      assert.equal(badCheck.status, 400)
      assert.equal(badCheck.body.code, 'INVALID_USERNAME')

      const phoneCheck = await request(app).get('/api/v1/auth/username/check?username=9876543210')
      assert.equal(phoneCheck.status, 400)

      const freeCheck = await request(app).get(`/api/v1/auth/username/check?username=${primaryUsername.toUpperCase()}`)
      assert.equal(freeCheck.status, 200)
      assert.equal(freeCheck.body.available, true)
      assert.equal(freeCheck.body.username, primaryUsername)
    })

    await t.test('2. Invalid username formats are rejected on registration (400)', async () => {
      for (const badUsername of ['ab', 'has space', 'bad@name', '9876543210']) {
        const res = await request(app).post('/api/v1/auth/register').send({
          name: 'Invalid Username Test',
          username: badUsername,
          email: emailB,
          phone: phoneB,
          password,
        })
        assert.equal(res.status, 400, `Expected 400 for username "${badUsername}"`)
      }
    })

    await t.test('3. Register with mixed-case username, block pending login, then verify OTP', async () => {
      const reg = await request(app).post('/api/v1/auth/register').send({
        name: 'Primary Username User',
        username: `  ${primaryUsername.toUpperCase()}  `,
        email: emailA,
        phone: phoneA,
        password,
      })
      assert.equal(reg.status, 201)
      assert.equal(reg.body.requiresVerification, true)
      assert.equal(reg.body.user.username, primaryUsername)
      assert.equal(reg.body.user.phoneVerified, false)
      assert.ok(lastOtp)

      // Pending account: wrong password returns 401 (anti-enumeration), right password returns 403 EMAIL_NOT_VERIFIED
      const pendingWrongPass = await request(app).post('/api/v1/auth/login').send({
        identifier: primaryUsername,
        password: 'WrongPassword@1',
      })
      assert.equal(pendingWrongPass.status, 401)

      const pendingUsername = await request(app).post('/api/v1/auth/login').send({
        identifier: primaryUsername,
        password,
      })
      assert.equal(pendingUsername.status, 403)
      assert.equal(pendingUsername.body.code, 'EMAIL_NOT_VERIFIED')

      const pendingEmail = await request(app).post('/api/v1/auth/login').send({
        identifier: emailA,
        password,
      })
      assert.equal(pendingEmail.status, 403)
      assert.equal(pendingEmail.body.code, 'EMAIL_NOT_VERIFIED')

      const verify = await request(app).post('/api/v1/auth/signup/verify-otp').send({
        email: emailA,
        otp: lastOtp,
      })
      assert.equal(verify.status, 200)
      assert.equal(verify.body.user.username, primaryUsername)
    })

    await t.test('4. Duplicate case-insensitive username rejected (409) & partial index preserves username-less accounts', async () => {
      const takenCheck = await request(app).get(`/api/v1/auth/username/check?username=${primaryUsername.toUpperCase()}`)
      assert.equal(takenCheck.status, 200)
      assert.equal(takenCheck.body.available, false)

      const dupReg = await request(app).post('/api/v1/auth/register').send({
        name: 'Duplicate Username User',
        username: primaryUsername.toUpperCase(),
        email: emailB,
        phone: phoneB,
        password,
      })
      assert.equal(dupReg.status, 409)
      assert.equal(dupReg.body.code, 'USERNAME_TAKEN')

      // Two users without username must both persist without colliding on uniq_user_username
      const r1 = await request(app).post('/api/v1/auth/register').send({
        name: 'Legacy User One',
        email: emailNoUsername1,
        phone: phoneNoUsername1,
        password,
      })
      assert.equal(r1.status, 201)
      const r2 = await request(app).post('/api/v1/auth/register').send({
        name: 'Legacy User Two',
        email: emailNoUsername2,
        phone: phoneNoUsername2,
        password,
      })
      assert.equal(r2.status, 201)
    })

    await t.test('5. Email login, case-insensitive username login, and invalid credentials', async () => {
      const byEmail = await request(app).post('/api/v1/auth/login').send({
        identifier: `  ${emailA.toUpperCase()} `,
        password,
      })
      assert.equal(byEmail.status, 200)
      assert.equal(byEmail.body.user.username, primaryUsername)

      const byUsername = await request(app).post('/api/v1/auth/login').send({
        identifier: `  ${primaryUsername.toUpperCase()} `,
        password,
      })
      assert.equal(byUsername.status, 200)
      assert.equal(byUsername.body.user.email, emailA)

      const cookies = byUsername.headers['set-cookie'] || []
      const me = await request(app).get('/api/v1/auth/me').set('Cookie', cookies)
      assert.equal(me.status, 200)
      assert.equal(me.body.user.username, primaryUsername)

      const badPass = await request(app).post('/api/v1/auth/login').send({
        identifier: primaryUsername,
        password: 'WrongPassword@9',
      })
      assert.equal(badPass.status, 401)

      const unknownUser = await request(app).post('/api/v1/auth/login').send({
        identifier: `nonexistent_${suffix}`,
        password,
      })
      assert.equal(unknownUser.status, 401)
      assert.equal(unknownUser.body.message, badPass.body.message)

      const nosqlInj = await request(app).post('/api/v1/auth/login').send({
        identifier: { $ne: '' },
        password,
      })
      assert.equal(nosqlInj.status, 400)
    })

    await t.test('6. Mobile login disabled by default & verified-only when enabled', async () => {
      env.mobileLoginEnabled = false
      const disabledMobile = await request(app).post('/api/v1/auth/login').send({
        identifier: phoneA,
        password,
      })
      assert.equal(disabledMobile.status, 403)
      assert.equal(disabledMobile.body.code, 'MOBILE_LOGIN_DISABLED')

      // Even if enabled, unverified phone is strictly rejected (and wrong password gives generic 401)
      env.mobileLoginEnabled = true
      const unverifiedWrongPass = await request(app).post('/api/v1/auth/login').send({
        identifier: phoneA,
        password: 'WrongPassword@1',
      })
      assert.equal(unverifiedWrongPass.status, 401)

      const unverifiedPhone = await request(app).post('/api/v1/auth/login').send({
        identifier: phoneA,
        password,
      })
      assert.equal(unverifiedPhone.status, 403)
      assert.equal(unverifiedPhone.body.code, 'PHONE_NOT_VERIFIED')

      // Mark phone verified explicitly to validate verified-phone login & profile-change reset
      await User.updateOne(
        { email: emailA },
        { $set: { phoneVerified: true, phoneVerifiedAt: new Date() } }
      )

      const verifiedMobile = await request(app).post('/api/v1/auth/login').send({
        identifier: phoneA,
        password,
      })
      assert.equal(verifiedMobile.status, 200)
      assert.equal(verifiedMobile.body.user.phoneVerified, true)

      const cookies = verifiedMobile.headers['set-cookie'] || []
      const xsrfToken = (cookies.find((c) => c.startsWith('XSRF-TOKEN=')) || '')
        .split(';')[0]
        .split('=')[1] || ''
      const profileUpdate = await request(app)
        .put('/api/v1/users/profile')
        .set('Cookie', cookies)
        .set('X-XSRF-TOKEN', xsrfToken)
        .send({ phone: updatedPhoneA })
      assert.equal(profileUpdate.status, 200)
      assert.equal(profileUpdate.body.user.phoneVerified, false)

      const reLoginNewPhone = await request(app).post('/api/v1/auth/login').send({
        identifier: updatedPhoneA,
        password,
      })
      assert.equal(reLoginNewPhone.status, 403)
      assert.equal(reLoginNewPhone.body.code, 'PHONE_NOT_VERIFIED')
    })

    await t.test('7. Disabled account rejected across email and username login without enumeration', async () => {
      await User.updateOne({ email: emailA }, { $set: { isActive: false } })

      const disabledEmail = await request(app).post('/api/v1/auth/login').send({
        identifier: emailA,
        password,
      })
      assert.equal(disabledEmail.status, 401)

      const disabledUsername = await request(app).post('/api/v1/auth/login').send({
        identifier: primaryUsername,
        password,
      })
      assert.equal(disabledUsername.status, 401)
    })
  }
)
