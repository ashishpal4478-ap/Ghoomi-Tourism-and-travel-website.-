const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const test = require('node:test')
const assert = require('node:assert/strict')
const request = require('supertest')

process.env.NODE_ENV = 'test'

const env = require('../src/config/env')
const { connectToDatabase, disconnectFromDatabase } = require('../src/config/db')
const { createApp } = require('../src/app')
const { setMailTransporterForTests } = require('../src/utils/mailer')
const { setOAuthFetchForTests } = require('../src/services/oauthService')
const User = require('../src/models/User')
const Booking = require('../src/models/Booking')
const Notification = require('../src/models/Notification')

const hasRealMongo =
  Boolean(env.mongodbUri) &&
  !env.mongodbUri.includes('YOUR_PASSWORD') &&
  !env.mongodbUri.includes('<db_password>')

function extractXsrf(cookies) {
  const pair = (cookies || []).find((c) => c.startsWith('XSRF-TOKEN='))
  return pair ? pair.split(';')[0].split('=')[1] : ''
}

function hasSessionCookie(cookies) {
  return (cookies || []).some((c) => c.startsWith('ghoomi_session=') && !c.startsWith('ghoomi_session=;'))
}

function decodeBase32(str) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  let bits = 0
  let value = 0
  const bytes = []
  for (const ch of String(str).replace(/=+$/, '').toUpperCase()) {
    const idx = alphabet.indexOf(ch)
    if (idx === -1) continue
    value = (value << 5) | idx
    bits += 5
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255)
      bits -= 8
    }
  }
  return Buffer.from(bytes)
}

function generateTotp(secret, stepOffset = 0) {
  const key = decodeBase32(secret)
  const step = Math.floor(Date.now() / 1000 / 30) + stepOffset
  const buf = Buffer.alloc(8)
  buf.writeBigUInt64BE(BigInt(step))
  const hmac = crypto.createHmac('sha1', key).update(buf).digest()
  const offset = hmac[hmac.length - 1] & 0x0f
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff)
  return String(code % 1_000_000).padStart(6, '0')
}

test('Pathak frontend integration modules & guards are wired to current backend contracts', () => {
  const frontendRoot = path.resolve(__dirname, '../../frontend/src')
  const requiredFiles = [
    'lib/auth-navigation.ts',
    'lib/auth-session.ts',
    'components/auth/auth-guard.tsx',
    'components/auth/complete-profile-modal.tsx',
    'components/dashboard/DashboardStates.tsx',
    'app/profile/layout.tsx',
    'app/dashboard/preview/page.tsx',
  ]

  for (const rel of requiredFiles) {
    assert.ok(fs.existsSync(path.join(frontendRoot, rel)), `Missing integrated file: ${rel}`)
  }

  const ghoomiApiSrc = fs.readFileSync(path.join(frontendRoot, 'services/ghoomi-api.ts'), 'utf8')
  const bookingsSrc = fs.readFileSync(path.join(frontendRoot, 'app/bookings/page.tsx'), 'utf8')
  const profileSrc = fs.readFileSync(path.join(frontendRoot, 'app/profile/page.tsx'), 'utf8')
  const signupSrc = fs.readFileSync(path.join(frontendRoot, 'components/auth/signup-form.tsx'), 'utf8')
  const loginSrc = fs.readFileSync(path.join(frontendRoot, 'components/auth/login-form.tsx'), 'utf8')
  const shellSrc = fs.readFileSync(path.join(frontendRoot, 'components/layout/AppShell.tsx'), 'utf8')
  const dashSrc = fs.readFileSync(path.join(frontendRoot, 'components/dashboard/Dashboard.tsx'), 'utf8')

  assert.ok(ghoomiApiSrc.includes('completeProfile'))
  assert.ok(ghoomiApiSrc.includes('invalidateSessionCache'))
  assert.ok(bookingsSrc.includes('CompleteProfileModal'))
  assert.ok(bookingsSrc.includes('isProfileComplete'))
  assert.ok(profileSrc.includes('normalizeUsername'))
  assert.ok(signupSrc.includes('ghoomi-signup-glass'))
  assert.ok(signupSrc.includes('GoogleButton'))
  assert.ok(signupSrc.includes('useGoogleAuth'))
  assert.equal(signupSrc.includes('EmailLoginModal'), false)
  assert.equal(signupSrc.includes('EmailButton'), false)
  assert.ok(signupSrc.includes('/verify-otp?mode=signup'))
  assert.ok(loginSrc.includes('EmailLoginModal'))
  assert.ok(loginSrc.includes('MobileLoginModal'))
  assert.ok(loginSrc.includes('MfaChallengeModal'))
  assert.ok(loginSrc.includes("oauthStatus === 'mfa_required'"))
  assert.ok(shellSrc.includes('LOGOUT_REDIRECT'))
  assert.ok(dashSrc.includes('LOGOUT_REDIRECT'))
  assert.ok(dashSrc.includes('REQUEST_TIMEOUT = 15000'))
  assert.ok(dashSrc.includes('OfflineState'))
  assert.ok(dashSrc.includes('SessionExpiredState'))
  assert.ok(dashSrc.includes('FirstTimeUserState'))
  assert.ok(dashSrc.includes('IncompleteProfileState'))
  assert.ok(bookingsSrc.includes('cancellationLock'))
  assert.ok(bookingsSrc.includes('cancelDialog'))
})

test(
  'Backend Pathak Integration: Username profile update, Signup OTP, OAuth popup/redirect, MFA challenge, Mobile disabled guard & RBAC',
  { skip: !hasRealMongo },
  async (t) => {
    const conn = await connectToDatabase()
    assert.equal(conn.connected, true)

    const app = createApp()
    const runId = Date.now()
    const emailUser = `pathak.int.${runId}@example.com`
    const phoneUser = `+919871${String(runId).slice(-6)}`
    const usernameA = `pathak_a_${String(runId).slice(-6)}`
    const usernameB = `pathak_b_${String(runId).slice(-6)}`
    const googleEmail = `pathak.oauth.${runId}@example.com`
    const partnerEmail = `pathak.partner.${runId}@example.com`
    const partnerPhone = `+919872${String(runId).slice(-6)}`
    const password = 'Pathak@StrongPassword1'

    const sentOtps = []
    t.before(() => {
      setMailTransporterForTests({
        async sendMail(opts) {
          const match = String(opts.text || '').match(/\b(\d{6})\b/)
          sentOtps.push({ to: opts.to, otp: match ? match[1] : '' })
          return { accepted: [opts.to], rejected: [], response: '250 OK' }
        },
      })
    })

    t.after(async () => {
      setMailTransporterForTests(null)
      setOAuthFetchForTests(null)
      const users = await User.find({
        email: { $in: [emailUser, googleEmail, partnerEmail] },
      }).select('_id')
      const userIds = users.map((u) => u._id)
      if (userIds.length > 0) {
        await Booking.deleteMany({ user: { $in: userIds } })
        await Notification.deleteMany({ user: { $in: userIds } })
        await User.deleteMany({ _id: { $in: userIds } })
      }
      await disconnectFromDatabase()
    })

    await t.test('1. Signup creates inactive PENDING_EMAIL user without session and activates via OTP', async () => {
      const regRes = await request(app).post('/api/v1/auth/register').send({
        name: 'Pathak Integration User',
        username: usernameA,
        email: emailUser,
        phone: phoneUser,
        password,
        accountType: 'traveller',
      })

      assert.equal(regRes.status, 201)
      assert.equal(regRes.body.requiresVerification, true)
      assert.equal(regRes.body.user.isActive, false)
      assert.equal(regRes.body.user.verificationStatus, 'PENDING_EMAIL')
      assert.equal(hasSessionCookie(regRes.headers['set-cookie']), false)

      const unverifiedLogin = await request(app).post('/api/v1/auth/login').send({
        identifier: usernameA,
        password,
      })
      assert.equal(unverifiedLogin.status, 403)
      assert.equal(unverifiedLogin.body.code, 'EMAIL_NOT_VERIFIED')

      const otpEntry = [...sentOtps].reverse().find((x) => x.to === emailUser)
      assert.ok(otpEntry?.otp)

      const verifyRes = await request(app).post('/api/v1/auth/signup/verify-otp').send({
        email: emailUser,
        otp: otpEntry.otp,
      })
      assert.equal(verifyRes.status, 200)
      assert.equal(verifyRes.body.user.isActive, true)
      assert.equal(verifyRes.body.user.verificationStatus, 'VERIFIED')
    })

    await t.test('2. Google OAuth popup mode redirects to /oauth/complete and incomplete user completes username + phone profile', async () => {
      const savedClientId = env.googleOAuth.clientId
      const savedClientSecret = env.googleOAuth.clientSecret
      env.googleOAuth.clientId = 'test-google-client-id'
      env.googleOAuth.clientSecret = 'test-google-client-secret'

      setOAuthFetchForTests(async (url) => {
        if (String(url).includes('oauth2.googleapis.com/token')) {
          return {
            ok: true,
            async json() {
              return { access_token: 'mock-access-token' }
            },
          }
        }
        return {
          ok: true,
          async json() {
            return {
              sub: `google-sub-${runId}`,
              email: googleEmail,
              email_verified: true,
              name: 'Google Traveller',
            }
          },
        }
      })

      try {
        const oauthAgent = request.agent(app)
        const startPopupRes = await oauthAgent
          .post('/api/v1/auth/oauth/google/start')
          .send({ intent: 'sign_in', mode: 'popup' })

        assert.equal(startPopupRes.status, 200)
        const authUrl = new URL(startPopupRes.body.authorizationUrl)
        const state = authUrl.searchParams.get('state')
        assert.ok(state)

        const callbackRes = await oauthAgent
          .get('/api/v1/auth/oauth/google/callback')
          .query({ code: 'mock-oauth-code', state })

        assert.equal(callbackRes.status, 302)
        assert.ok(
          callbackRes.headers.location.includes('/oauth/complete?status=success'),
          `Expected popup /oauth/complete redirect, got: ${callbackRes.headers.location}`
        )

        const csrfRes = await oauthAgent.get('/api/v1/auth/csrf')
        assert.equal(csrfRes.status, 200)
        const csrfToken = extractXsrf(csrfRes.headers['set-cookie'])

        // Initially Google user has no username or phone -> update via PUT /users/profile
        const duplicateUsernameRes = await oauthAgent
          .put('/api/v1/users/profile')
          .set('X-XSRF-TOKEN', csrfToken)
          .send({
            username: usernameA.toUpperCase(),
            phone: '+919873123456',
          })
        assert.equal(duplicateUsernameRes.status, 409)
        assert.equal(duplicateUsernameRes.body.code, 'USERNAME_TAKEN')

        const invalidUsernameRes = await oauthAgent
          .put('/api/v1/users/profile')
          .set('X-XSRF-TOKEN', csrfToken)
          .send({ username: 'ab' })
        assert.equal(invalidUsernameRes.status, 400)

        const directEmailChange = await oauthAgent
          .put('/api/v1/users/profile')
          .set('X-XSRF-TOKEN', csrfToken)
          .send({ email: `other.${runId}@example.com` })
        assert.equal(directEmailChange.status, 403)
        assert.equal(directEmailChange.body.code, 'EMAIL_CHANGE_REQUIRES_VERIFICATION')

        const completeRes = await oauthAgent
          .put('/api/v1/users/profile')
          .set('X-XSRF-TOKEN', csrfToken)
          .send({
            username: usernameB.toUpperCase(),
            phone: '+919873654321',
          })
        assert.equal(completeRes.status, 200)
        assert.equal(completeRes.body.user.username, usernameB)
        assert.equal(completeRes.body.user.phone, '+919873654321')
        assert.equal(completeRes.body.user.phoneVerified, false)

        const meAfterComplete = await oauthAgent.get('/api/v1/auth/me')
        assert.equal(meAfterComplete.status, 200)
        assert.equal(meAfterComplete.body.user.username, usernameB)
        assert.equal(meAfterComplete.body.user.phone, '+919873654321')
      } finally {
        setOAuthFetchForTests(null)
        env.googleOAuth.clientId = savedClientId
        env.googleOAuth.clientSecret = savedClientSecret
      }
    })

    await t.test('3. MFA challenge blocks /auth/me until TOTP verified and mobile login stays guarded when disabled', async () => {
      const mobileSendRes = await request(app).post('/api/v1/auth/mobile/send-otp').send({ phone: phoneUser })
      assert.equal(mobileSendRes.status, 403)
      assert.equal(mobileSendRes.body.code, 'MOBILE_LOGIN_DISABLED')

      const mfaAgent = request.agent(app)
      const loginRes = await mfaAgent.post('/api/v1/auth/login').send({
        identifier: usernameA,
        password,
      })
      assert.equal(loginRes.status, 200)
      const xsrf = extractXsrf(loginRes.headers['set-cookie'])

      const setupRes = await mfaAgent.post('/api/v1/auth/mfa/setup').set('X-XSRF-TOKEN', xsrf).send({})
      assert.equal(setupRes.status, 200)
      const secret = setupRes.body.secret
      const totpCode = generateTotp(secret)

      const enableRes = await mfaAgent
        .post('/api/v1/auth/mfa/enable')
        .set('X-XSRF-TOKEN', xsrf)
        .send({ totpCode })
      assert.equal(enableRes.status, 200)
      assert.equal(enableRes.body.mfaEnabled, true)

      const freshAgent = request.agent(app)
      const challengeLogin = await freshAgent.post('/api/v1/auth/login').send({
        identifier: emailUser,
        password,
      })
      assert.equal(challengeLogin.status, 200)
      assert.equal(challengeLogin.body.mfaRequired, true)
      assert.equal(hasSessionCookie(challengeLogin.headers['set-cookie']), false)

      // /auth/me must fail before MFA completion
      const blockedMe = await freshAgent.get('/api/v1/auth/me')
      assert.equal(blockedMe.status, 401)

      const challengeXsrf = extractXsrf(challengeLogin.headers['set-cookie'])
      const wrongMfa = await freshAgent
        .post('/api/v1/auth/mfa/verify')
        .set('X-XSRF-TOKEN', challengeXsrf)
        .send({ code: '000000' })
      assert.equal(wrongMfa.status, 401)

      // Use next/valid TOTP step or recovery code from enableRes if current step was already consumed
      const recoveryCode = enableRes.body.recoveryCodes[0]
      const verifyMfa = await freshAgent
        .post('/api/v1/auth/mfa/verify')
        .set('X-XSRF-TOKEN', challengeXsrf)
        .send({ code: recoveryCode })
      assert.equal(verifyMfa.status, 200)
      assert.equal(verifyMfa.body.usedRecoveryCode, true)

      const allowedMe = await freshAgent.get('/api/v1/auth/me')
      assert.equal(allowedMe.status, 200)
      assert.equal(allowedMe.body.user.username, usernameA)
    })

    await t.test('4. Partner applicant role stays PARTNER_APPLICANT and is blocked from admin endpoints', async () => {
      const regPartner = await request(app).post('/api/v1/auth/register').send({
        name: 'Partner Applicant',
        email: partnerEmail,
        phone: partnerPhone,
        password,
        accountType: 'partner_application',
        businessCategories: ['hotels'],
        businessDetails: { businessName: 'Hilltop Stay', businessType: 'Boutique', city: 'Manali' },
      })
      assert.equal(regPartner.status, 201)
      assert.equal(regPartner.body.user.role, 'PARTNER_APPLICANT')

      const otpEntry = [...sentOtps].reverse().find((x) => x.to === partnerEmail)
      await request(app).post('/api/v1/auth/signup/verify-otp').send({ email: partnerEmail, otp: otpEntry.otp })

      const partnerAgent = request.agent(app)
      const loginPartner = await partnerAgent.post('/api/v1/auth/login').send({
        email: partnerEmail,
        password,
      })
      assert.equal(loginPartner.status, 200)
      assert.equal(loginPartner.body.user.role, 'PARTNER_APPLICANT')

      const adminDenied = await partnerAgent.get('/api/v1/admin/users')
      assert.equal(adminDenied.status, 403)
    })

    await t.test('5. Booking lifecycle, status forgery guard, concurrent idempotency & notification isolation', async () => {
      const bookAgent = request.agent(app)
      const bookResLogin = await bookAgent.post('/api/v1/auth/email/send-otp').send({ email: googleEmail })
      assert.equal(bookResLogin.status, 200)
      const loginOtp = [...sentOtps].reverse().find((x) => x.to === googleEmail)
      assert.ok(loginOtp?.otp)
      const verifyLoginOtp = await bookAgent.post('/api/v1/auth/email/verify-otp').send({
        email: googleEmail,
        otp: loginOtp.otp,
      })
      assert.equal(verifyLoginOtp.status, 200)
      const xsrfBook = extractXsrf(verifyLoginOtp.headers['set-cookie'])

      const partnerAgent = request.agent(app)
      const loginPartner = await partnerAgent.post('/api/v1/auth/login').send({
        email: partnerEmail,
        password,
      })
      assert.equal(loginPartner.status, 200)

      const futureDate = new Date(Date.now() + 21 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
      const sharedIdem = `pathak-idem-${runId}`
      const payload = {
        serviceName: 'Pathak Integration Retreat',
        serviceCategory: 'holiday',
        customerName: 'Google Traveller',
        customerEmail: googleEmail,
        customerPhone: '+919873654321',
        travelDate: futureDate,
        destination: 'Udaipur',
        travellerCount: 2,
        // Attempted client-side status/payment forgery must be ignored by server
        status: 'CONFIRMED_BY_PROVIDER',
        paymentStatus: 'VERIFIED_PAID',
        idempotencyKey: sharedIdem,
      }

      // Concurrent duplicate submissions with the same idempotencyKey
      const [r1, r2] = await Promise.all([
        bookAgent.post('/api/v1/bookings').set('X-XSRF-TOKEN', xsrfBook).send(payload),
        bookAgent.post('/api/v1/bookings').set('X-XSRF-TOKEN', xsrfBook).send(payload),
      ])
      const statuses = [r1.status, r2.status].sort((a, b) => a - b)
      assert.deepEqual(statuses, [200, 201])
      const createdRes = r1.status === 201 ? r1 : r2
      const replayRes = r1.status === 200 ? r1 : r2
      assert.equal(createdRes.body.booking.status, 'PENDING_REVIEW')
      assert.equal(createdRes.body.booking.paymentStatus, 'UNPAID')
      assert.equal(replayRes.body.idempotentReplay, true)
      assert.ok(replayRes.body.booking?._id)
      assert.equal(String(replayRes.body.booking._id), String(createdRes.body.booking._id))

      // Confirm only 1 booking row persisted in MongoDB for that user & key
      const count = await Booking.countDocuments({ user: verifyLoginOtp.body.user.id, idempotencyKey: sharedIdem })
      assert.equal(count, 1)

      // Another user reusing the same idempotencyKey string must not see user A's booking (owner isolation)
      const crossIdemRes = await partnerAgent
        .post('/api/v1/bookings')
        .set('X-XSRF-TOKEN', extractXsrf(loginPartner.headers['set-cookie']))
        .send({
          ...payload,
          customerName: 'Partner Applicant',
          customerEmail: partnerEmail,
          customerPhone: partnerPhone,
          idempotencyKey: sharedIdem,
        })
      assert.equal(crossIdemRes.status, 201)
      assert.notEqual(String(crossIdemRes.body.booking._id), String(createdRes.body.booking._id))

      // Notification created for booking & isolated per user
      const notifRes = await bookAgent.get('/api/v1/notifications')
      assert.equal(notifRes.status, 200)
      assert.ok(notifRes.body.notifications.length >= 1)
      const myNotifId = notifRes.body.notifications[0]._id

      const crossNotifMark = await partnerAgent
        .patch(`/api/v1/notifications/${myNotifId}/read`)
        .set('X-XSRF-TOKEN', extractXsrf(loginPartner.headers['set-cookie']))
        .send({})
      assert.equal(crossNotifMark.status, 404)

      // Happy-path cancellation + CONFIRMED_BY_PROVIDER protection
      const cancelOk = await bookAgent
        .patch(`/api/v1/bookings/${createdRes.body.booking._id}/cancel`)
        .set('X-XSRF-TOKEN', xsrfBook)
        .send({})
      assert.equal(cancelOk.status, 200)
      assert.equal(cancelOk.body.booking.status, 'CANCELLED')

      await Booking.updateOne(
        { _id: createdRes.body.booking._id },
        { $set: { status: 'CONFIRMED_BY_PROVIDER' } }
      )
      const cancelConfirmed = await bookAgent
        .patch(`/api/v1/bookings/${createdRes.body.booking._id}/cancel`)
        .set('X-XSRF-TOKEN', xsrfBook)
        .send({})
      assert.equal(cancelConfirmed.status, 409)
    })
  }
)
