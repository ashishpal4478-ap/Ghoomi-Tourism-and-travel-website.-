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
const {
  isStateValid,
  setOAuthFetchForTests,
  processGoogleOAuthUser,
} = require('../src/services/oauthService')

const hasRealMongo =
  Boolean(env.mongodbUri) &&
  !env.mongodbUri.includes('YOUR_PASSWORD') &&
  !env.mongodbUri.includes('<db_password>')

test('OAuth state validation uses exact match and rejects missing/mismatched state', () => {
  assert.equal(isStateValid('abc123', 'abc123'), true)
  assert.equal(isStateValid('abc123', 'abc124'), false)
  assert.equal(isStateValid('', 'abc123'), false)
  assert.equal(isStateValid('abc123', ''), false)
  assert.equal(isStateValid(null, 'abc123'), false)
})

test('Frontend LoginForm preserves ?oauth=success (verified via authApi.me), role routing, ?oauth=error, scoped email focus, and optional OAuth profile phone', () => {
  const loginFormPath = path.resolve(__dirname, '../../frontend/src/components/auth/login-form.tsx')
  const signupFormPath = path.resolve(__dirname, '../../frontend/src/components/auth/signup-form.tsx')
  const brandPanelPath = path.resolve(__dirname, '../../frontend/src/components/auth/brand-panel.tsx')
  const profilePath = path.resolve(__dirname, '../../frontend/src/app/profile/page.tsx')
  const authApiPath = path.resolve(__dirname, '../../frontend/src/services/auth-api.ts')
  const source = fs.readFileSync(loginFormPath, 'utf8')
  const signupSource = fs.readFileSync(signupFormPath, 'utf8')
  const brandSource = fs.readFileSync(brandPanelPath, 'utf8')
  const profileSource = fs.readFileSync(profilePath, 'utf8')
  const authApiSource = fs.readFileSync(authApiPath, 'utf8')
  assert.ok(source.includes("params.get('oauth')"))
  assert.ok(source.includes("oauthStatus === 'success'"))
  assert.ok(source.includes('authApi'))
  assert.ok(source.includes('.me()'))
  assert.ok(source.includes('getPostLoginRoute('))
  assert.ok(source.includes("oauthStatus === 'error'"))
  assert.ok(source.includes('formRef.current?.querySelector'))
  assert.equal(source.includes("document.querySelector<HTMLInputElement>('input[name=\"email\"]')"), false)
  assert.ok(source.includes('useGoogleAuth'))
  assert.ok(source.includes('EmailLoginModal'))
  assert.ok(signupSource.includes('formRef.current?.querySelector'))
  assert.equal(signupSource.includes("document.querySelector<HTMLInputElement>('input[name=\"email\"]')"), false)
  assert.ok(brandSource.includes('pointer-events-none'))
  assert.equal(profileSource.includes('!phone.trim()'), false)
  assert.ok(authApiSource.includes("role === 'USER' ? '/dashboard' : '/profile'"))
})

test('Google OAuth2 configuration and .env.example use /api/v1/auth/oauth/google/callback', () => {
  const envExample = fs.readFileSync(path.resolve(__dirname, '../.env.example'), 'utf8')
  assert.ok(envExample.includes('GOOGLE_OAUTH_REDIRECT_URI=http://localhost:5000/api/v1/auth/oauth/google/callback'))
  assert.equal(envExample.includes('/api/v1/auth/google/callback'), false)
})

test('Google OAuth2 returns 503 / error redirect when credentials are unconfigured', () => {
  const saved = { ...env.googleOAuth }
  env.googleOAuth.clientId = ''
  env.googleOAuth.clientSecret = ''

  const app = createApp()
  return Promise.all([
    request(app)
      .post('/api/v1/auth/oauth/google/start')
      .send({ intent: 'sign_in' })
      .then((res) => {
        assert.equal(res.status, 503)
        assert.equal(res.body.success, false)
      }),
    request(app)
      .get('/api/v1/auth/oauth/google')
      .then((res) => {
        assert.equal(res.status, 302)
        assert.ok(res.headers.location.includes('oauth=error'))
      }),
  ]).finally(() => {
    Object.assign(env.googleOAuth, saved)
  })
})

test('Google OAuth2 end-to-end callback, linking, missing-phone partial index, and negative cases', { skip: !hasRealMongo }, async (t) => {
  const runId = `${Date.now()}-${Math.floor(Math.random() * 1000)}`
  const oauthNewEmail1 = `oauth.new1.${runId}@example.com`
  const oauthNewEmail2 = `oauth.new2.${runId}@example.com`
  const linkedEmail = `oauth.linked.${runId}@example.com`
  const linkedPhone = `95${String(Date.now()).slice(-8)}`
  const disabledEmail = `oauth.disabled.${runId}@example.com`
  const disabledPhone = `94${String(Date.now()).slice(-8)}`
  const savedOAuthConfig = { ...env.googleOAuth }

  let app

  t.before(async () => {
    env.googleOAuth.clientId = 'test-google-client-id.apps.googleusercontent.com'
    env.googleOAuth.clientSecret = 'test-google-client-secret-value'
    env.googleOAuth.redirectUri = 'http://localhost:5000/api/v1/auth/oauth/google/callback'
    env.googleOAuth.frontendRedirectUri = 'http://localhost:3000/login'

    const conn = await connectToDatabase()
    assert.equal(conn.connected, true, `Expected MongoDB connection: ${conn.error}`)
    app = createApp()
  })

  t.after(async () => {
    setOAuthFetchForTests(null)
    setMailTransporterForTests(null)
    Object.assign(env.googleOAuth, savedOAuthConfig)
    if (mongoose.connection.readyState === 1) {
      const users = await User.find({
        email: { $in: [oauthNewEmail1, oauthNewEmail2, linkedEmail, disabledEmail] },
      })
        .select('_id')
        .lean()
      const userIds = users.map((u) => u._id)
      if (userIds.length > 0) {
        await Notification.deleteMany({ user: { $in: userIds } })
      }
      await User.deleteMany({
        email: { $in: [oauthNewEmail1, oauthNewEmail2, linkedEmail, disabledEmail] },
      })
      await mongoose.disconnect()
    }
  })

  await t.test('1. Authorization start issues HttpOnly state cookie and valid Google authorization URL', async () => {
    const startRes = await request(app)
      .post('/api/v1/auth/oauth/google/start')
      .send({ intent: 'sign_in' })

    assert.equal(startRes.status, 200)
    assert.equal(startRes.body.success, true)
    const authUrl = new URL(startRes.body.authorizationUrl)
    assert.equal(authUrl.origin, 'https://accounts.google.com')
    assert.equal(authUrl.searchParams.get('client_id'), env.googleOAuth.clientId)
    assert.equal(authUrl.searchParams.get('redirect_uri'), env.googleOAuth.redirectUri)
    assert.equal(authUrl.searchParams.get('scope'), 'openid profile email')
    assert.ok(authUrl.searchParams.get('state'))

    const cookies = startRes.headers['set-cookie'] || []
    const stateCookie = cookies.find((c) => c.startsWith('ghoomi_oauth_state='))
    assert.ok(stateCookie)
    assert.ok(stateCookie.includes('HttpOnly'))
  })

  await t.test('2. Callback rejects missing or mismatched OAuth state without calling token endpoint', async () => {
    let fetchCalled = false
    setOAuthFetchForTests(async () => {
      fetchCalled = true
      throw new Error('Should not reach token exchange')
    })

    const startRes = await request(app).post('/api/v1/auth/oauth/google/start').send({ intent: 'sign_in' })
    const stateCookie = startRes.headers['set-cookie'].find((c) => c.startsWith('ghoomi_oauth_state=')).split(';')[0]

    const res = await request(app)
      .get('/api/v1/auth/oauth/google/callback')
      .set('Cookie', stateCookie)
      .query({ code: 'valid-code', state: 'tampered-state' })

    assert.equal(res.status, 302)
    assert.ok(res.headers.location.includes('oauth=error'))
    assert.equal(fetchCalled, false)
    const setCookies = res.headers['set-cookie'] || []
    assert.equal(setCookies.some((c) => c.startsWith('ghoomi_session=') && !c.includes('ghoomi_session=;')), false)
  })

  await t.test('3. Callback rejects invalid authorization code from Google token endpoint', async () => {
    setOAuthFetchForTests(async (url) => {
      assert.ok(String(url).includes('oauth2.googleapis.com/token'))
      return {
        ok: false,
        status: 400,
        async json() {
          return { error: 'invalid_grant' }
        },
      }
    })

    const startRes = await request(app).post('/api/v1/auth/oauth/google/start').send({ intent: 'sign_in' })
    const state = new URL(startRes.body.authorizationUrl).searchParams.get('state')
    const stateCookie = startRes.headers['set-cookie'].find((c) => c.startsWith('ghoomi_oauth_state=')).split(';')[0]

    const res = await request(app)
      .get('/api/v1/auth/oauth/google/callback')
      .set('Cookie', stateCookie)
      .query({ code: 'bad-code', state })

    assert.equal(res.status, 302)
    assert.ok(res.headers.location.includes('oauth=error'))
    const setCookies = res.headers['set-cookie'] || []
    assert.equal(setCookies.some((c) => c.startsWith('ghoomi_session=') && !c.includes('ghoomi_session=;')), false)
  })

  await t.test('4. Callback creates new USER without phone number, sets HttpOnly session, and partial index allows multiple phone-less OAuth users', async () => {
    const createViaCallback = async (email, sub, name) => {
      setOAuthFetchForTests(async (url) => {
        if (String(url).includes('oauth2.googleapis.com/token')) {
          return {
            ok: true,
            status: 200,
            async json() {
              return { access_token: `access-${sub}` }
            },
          }
        }
        return {
          ok: true,
          status: 200,
          async json() {
            return {
              sub,
              email,
              email_verified: true,
              name,
              picture: 'https://example.com/avatar.jpg',
            }
          },
        }
      })

      const startRes = await request(app).post('/api/v1/auth/oauth/google/start').send({ intent: 'sign_in' })
      const state = new URL(startRes.body.authorizationUrl).searchParams.get('state')
      const stateCookie = startRes.headers['set-cookie'].find((c) => c.startsWith('ghoomi_oauth_state=')).split(';')[0]

      return request(app)
        .get('/api/v1/auth/oauth/google/callback')
        .set('Cookie', stateCookie)
        .query({ code: `code-${sub}`, state })
    }

    const cb1 = await createViaCallback(oauthNewEmail1, `sub-1-${runId}`, 'Google User One')
    assert.equal(cb1.status, 302)
    assert.equal(cb1.headers.location, 'http://localhost:3000/login?oauth=success')

    const cb1Cookies = cb1.headers['set-cookie'] || []
    const sessionCookie = cb1Cookies.find((c) => c.startsWith('ghoomi_session='))
    assert.ok(sessionCookie)
    assert.ok(sessionCookie.includes('HttpOnly'))
    const xsrfToken1 = (cb1Cookies.find((c) => c.startsWith('XSRF-TOKEN=')) || '')
      .split(';')[0]
      .split('=')[1] || ''

    const meRes = await request(app).get('/api/v1/auth/me').set('Cookie', sessionCookie.split(';')[0])
    assert.equal(meRes.status, 200)
    assert.equal(meRes.body.user.email, oauthNewEmail1)
    assert.equal(meRes.body.user.role, 'USER')
    assert.equal(meRes.body.user.phone, '')
    assert.equal(meRes.body.user.emailVerified, true)
    assert.deepEqual(meRes.body.user.authProviders, ['google'])

    // Phone-less Google OAuth user can update profile without providing a phone number
    const profileUpdate = await request(app)
      .put('/api/v1/users/profile')
      .set('Cookie', cb1Cookies)
      .set('X-XSRF-TOKEN', xsrfToken1)
      .send({
        name: 'Google User One Updated',
        phone: '',
        preferences: { preferredCity: 'Goa', travelStyle: 'relaxed' },
      })
    assert.equal(profileUpdate.status, 200)
    assert.equal(profileUpdate.body.user.name, 'Google User One Updated')
    assert.equal(profileUpdate.body.user.phone, '')
    assert.equal(profileUpdate.body.user.preferences.preferredCity, 'Goa')

    // Second OAuth user without phone succeeds with partial unique phone index
    const cb2 = await createViaCallback(oauthNewEmail2, `sub-2-${runId}`, 'Google User Two')
    assert.equal(cb2.status, 302)
    assert.equal(cb2.headers.location, 'http://localhost:3000/login?oauth=success')
  })

  await t.test('5. Callback links existing local user WITHOUT overwriting passwordHash', async () => {
    const originalPassword = 'ExistingLocalPassword@2026!'
    let capturedSignupOtp = null
    setMailTransporterForTests({
      async sendMail(opts) {
        const match = String(opts.text || '').match(/\b(\d{6})\b/)
        capturedSignupOtp = match ? match[1] : null
        return { messageId: `oauth-linked-${runId}` }
      },
    })

    const reg = await request(app).post('/api/v1/auth/register').send({
      name: 'Existing Traveller',
      email: linkedEmail,
      phone: linkedPhone,
      password: originalPassword,
    })
    assert.equal(reg.status, 201)
    assert.match(String(capturedSignupOtp), /^\d{6}$/)

    const verified = await request(app).post('/api/v1/auth/signup/verify-otp').send({
      email: linkedEmail,
      otp: capturedSignupOtp,
    })
    assert.equal(verified.status, 200)

    const beforeDoc = await User.findOne({ email: linkedEmail }).select('+passwordHash').lean()
    assert.ok(beforeDoc.passwordHash)

    setOAuthFetchForTests(async (url) => {
      if (String(url).includes('oauth2.googleapis.com/token')) {
        return {
          ok: true,
          status: 200,
          async json() {
            return { access_token: 'access-linked' }
          },
        }
      }
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            sub: `sub-linked-${runId}`,
            email: linkedEmail,
            email_verified: true,
            name: 'Updated Name Ignored',
            picture: 'https://example.com/linked.jpg',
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
      .query({ code: 'code-linked', state })

    assert.equal(cb.status, 302)
    assert.equal(cb.headers.location, 'http://localhost:3000/login?oauth=success')

    const afterDoc = await User.findOne({ email: linkedEmail }).select('+passwordHash').lean()
    assert.equal(afterDoc.passwordHash, beforeDoc.passwordHash)
    assert.equal(afterDoc.role, 'USER')
    assert.ok(afterDoc.authProviders.includes('local'))
    assert.ok(afterDoc.authProviders.includes('google'))
    assert.ok(afterDoc.emailVerifiedAt)

    // Original local login still works
    const relogin = await request(app).post('/api/v1/auth/login').send({
      email: linkedEmail,
      password: originalPassword,
    })
    assert.equal(relogin.status, 200)
  })

  await t.test('6. Deactivated account is rejected by OAuth service and callback', async () => {
    await User.create({
      name: 'Disabled User',
      email: disabledEmail,
      phone: `+91${disabledPhone}`,
      passwordHash: '$2a$12$DisabledAccountHashPlaceholder1234567890123456789012',
      role: 'USER',
      isActive: false,
    })

    await assert.rejects(
      () =>
        processGoogleOAuthUser({
          sub: `sub-disabled-${runId}`,
          email: disabledEmail,
          name: 'Disabled User',
          picture: '',
        }),
      (err) => err && err.code === 'ACCOUNT_DISABLED'
    )

    setOAuthFetchForTests(async (url) => {
      if (String(url).includes('oauth2.googleapis.com/token')) {
        return {
          ok: true,
          status: 200,
          async json() {
            return { access_token: 'access-disabled' }
          },
        }
      }
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            sub: `sub-disabled-${runId}`,
            email: disabledEmail,
            email_verified: true,
            name: 'Disabled User',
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
      .query({ code: 'code-disabled', state })

    assert.equal(cb.status, 302)
    assert.ok(cb.headers.location.includes('oauth=error'))
    assert.ok(cb.headers.location.toLowerCase().includes('deactivated'))
    const setCookies = cb.headers['set-cookie'] || []
    assert.equal(setCookies.some((c) => c.startsWith('ghoomi_session=') && !c.includes('ghoomi_session=;')), false)
  })

  await t.test('7. Popup OAuth mode redirects callback to /oauth/complete while keeping redirect mode intact', async () => {
    setOAuthFetchForTests(async (url) => {
      if (String(url).includes('oauth2.googleapis.com/token')) {
        return {
          ok: true,
          status: 200,
          async json() {
            return { access_token: 'access-popup-user' }
          },
        }
      }
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            sub: `sub-1-${runId}`,
            email: oauthNewEmail1,
            email_verified: true,
            name: 'Popup Google User',
          }
        },
      }
    })

    const startRes = await request(app)
      .post('/api/v1/auth/oauth/google/start')
      .send({ intent: 'sign_in', mode: 'popup' })
    assert.equal(startRes.status, 200)
    const state = new URL(startRes.body.authorizationUrl).searchParams.get('state')
    const cookies = (startRes.headers['set-cookie'] || []).map((c) => c.split(';')[0])
    assert.ok(cookies.some((c) => c === 'ghoomi_oauth_mode=popup'))

    const cb = await request(app)
      .get('/api/v1/auth/oauth/google/callback')
      .set('Cookie', cookies)
      .query({ code: 'code-popup', state })

    assert.equal(cb.status, 302)
    assert.equal(cb.headers.location, 'http://localhost:3000/oauth/complete?status=success')
    const setCookies = cb.headers['set-cookie'] || []
    assert.ok(setCookies.some((c) => c.startsWith('ghoomi_session=') && c.includes('HttpOnly')))
  })
})
