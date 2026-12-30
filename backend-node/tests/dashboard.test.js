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
const Booking = require('../src/models/Booking')
const Notification = require('../src/models/Notification')
const { setMailTransporterForTests } = require('../src/utils/mailer')

const hasRealMongo =
  Boolean(env.mongodbUri) &&
  !env.mongodbUri.includes('YOUR_PASSWORD') &&
  !env.mongodbUri.includes('<db_password>')

test('Frontend role routing and protected Dashboard auth guards are wired consistently', () => {
  const authApiSrc = fs.readFileSync(
    path.resolve(__dirname, '../../frontend/src/services/auth-api.ts'),
    'utf8'
  )
  const dashboardSrc = fs.readFileSync(
    path.resolve(__dirname, '../../frontend/src/components/dashboard/Dashboard.tsx'),
    'utf8'
  )
  const landingSrc = fs.readFileSync(
    path.resolve(__dirname, '../../frontend/src/components/landing/LandingPage.tsx'),
    'utf8'
  )

  assert.ok(authApiSrc.includes("role === 'USER' ? '/dashboard' : '/profile'"))
  assert.ok(/authApi[\s\S]{0,20}\.me\(/.test(dashboardSrc))
  assert.ok(dashboardSrc.includes("if (res.user.role !== 'USER')"))
  assert.ok(dashboardSrc.includes("router.replace('/profile')"))
  assert.ok(dashboardSrc.includes('e.status === 401'))
  assert.ok(dashboardSrc.includes("router.replace('/login')"))
  assert.ok(/ghoomiApi[\s\S]{0,25}\.getBookings\(/.test(dashboardSrc))
  assert.ok(/ghoomiApi[\s\S]{0,25}\.getNotifications\(/.test(dashboardSrc))
  assert.ok(/ghoomiApi[\s\S]{0,25}\.getPackages\(/.test(dashboardSrc))
  assert.ok(dashboardSrc.includes('authApi.logout()'))
  assert.ok(landingSrc.includes("account === 'user' ? '/dashboard' : account === 'other' ? '/profile' : '/login'"))
})

test('Dashboard APIs, protected endpoints, role metadata, and logout revocation', { skip: !hasRealMongo }, async (t) => {
  const runId = `${Date.now()}-${Math.floor(Math.random() * 1000)}`
  const userEmail = `dash.user.${runId}@example.com`
  const userPhone = `97${String(Date.now()).slice(-8)}`
  const partnerEmail = `dash.partner.${runId}@example.com`
  const partnerPhone = `96${String(Date.now()).slice(-8)}`
  const password = 'Dashboard@2026!'

  let app
  let capturedOtp = null
  let userSessionCookie = null
  let userXsrfToken = ''
  let partnerSessionCookie = null
  let partnerXsrfToken = ''
  let notificationId = null

  t.before(async () => {
    const conn = await connectToDatabase()
    assert.equal(conn.connected, true, `Expected MongoDB connection: ${conn.error}`)
    app = createApp()

    setMailTransporterForTests({
      async sendMail(opts) {
        const match = String(opts.text || '').match(/\b(\d{6})\b/)
        capturedOtp = match ? match[1] : null
        return { messageId: `dash-${runId}` }
      },
    })
  })

  t.after(async () => {
    setMailTransporterForTests(null)
    if (mongoose.connection.readyState === 1) {
      const users = await User.find({ email: { $in: [userEmail, partnerEmail] } })
        .select('_id')
        .lean()
      const userIds = users.map((u) => u._id)
      if (userIds.length > 0) {
        await Booking.deleteMany({ user: { $in: userIds } })
        await Notification.deleteMany({ user: { $in: userIds } })
      }
      await User.deleteMany({ email: { $in: [userEmail, partnerEmail] } })
      await mongoose.disconnect()
    }
  })

  await t.test('1. Protected dashboard endpoints reject unauthenticated requests (401); packages is public (200)', async () => {
    const me = await request(app).get('/api/v1/auth/me')
    assert.equal(me.status, 401)

    const bookings = await request(app).get('/api/v1/bookings')
    assert.equal(bookings.status, 401)

    const notifications = await request(app).get('/api/v1/notifications')
    assert.equal(notifications.status, 401)

    const packages = await request(app).get('/api/v1/packages')
    assert.equal(packages.status, 200)
    assert.equal(packages.body.success, true)
    assert.ok(Array.isArray(packages.body.packages))
  })

  await t.test('2. Verified USER loads /auth/me, bookings, notifications (mark-read + isolation), and packages', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send({
      name: 'Dashboard Traveller',
      email: userEmail,
      phone: userPhone,
      password,
      accountType: 'traveller',
    })
    assert.equal(reg.status, 201)
    assert.match(String(capturedOtp), /^\d{6}$/)

    const verify = await request(app).post('/api/v1/auth/signup/verify-otp').send({
      email: userEmail,
      otp: capturedOtp,
    })
    assert.equal(verify.status, 200)

    const login = await request(app).post('/api/v1/auth/login').send({
      email: userEmail,
      password,
      rememberMe: false,
    })
    assert.equal(login.status, 200)
    assert.equal(login.body.user.role, 'USER')
    const loginCookies = login.headers['set-cookie'] || []
    userSessionCookie = loginCookies
      .filter((c) => c.startsWith('ghoomi_session=') || c.startsWith('XSRF-TOKEN='))
      .map((c) => c.split(';')[0])
    userXsrfToken = (loginCookies.find((c) => c.startsWith('XSRF-TOKEN=')) || '')
      .split(';')[0]
      .split('=')[1] || ''
    assert.ok(userSessionCookie.length >= 2)
    assert.ok(userXsrfToken)

    const me = await request(app).get('/api/v1/auth/me').set('Cookie', userSessionCookie)
    assert.equal(me.status, 200)
    assert.equal(me.body.user.role, 'USER')
    assert.equal(me.body.user.isActive, true)

    const bookings = await request(app).get('/api/v1/bookings').set('Cookie', userSessionCookie)
    assert.equal(bookings.status, 200)
    assert.ok(Array.isArray(bookings.body.bookings))

    const notifs = await request(app).get('/api/v1/notifications').set('Cookie', userSessionCookie)
    assert.equal(notifs.status, 200)
    assert.ok(Array.isArray(notifs.body.notifications))
    assert.ok(notifs.body.notifications.length >= 1)
    notificationId = notifs.body.notifications[0]._id

    const readRes = await request(app)
      .patch(`/api/v1/notifications/${notificationId}/read`)
      .set('Cookie', userSessionCookie)
      .set('X-XSRF-TOKEN', userXsrfToken)
      .send({})
    assert.equal(readRes.status, 200)
    assert.equal(readRes.body.notification.read, true)
  })

  await t.test('3. PARTNER_APPLICANT receives non-USER role on /auth/me and cannot read USER notification', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send({
      name: 'Dashboard Partner',
      email: partnerEmail,
      phone: partnerPhone,
      password,
      accountType: 'partner_application',
      businessCategories: ['hotels'],
      businessDetails: {
        businessName: 'Himalayan Stay',
        businessType: 'Boutique Hotel',
        city: 'Manali',
      },
    })
    assert.equal(reg.status, 201)
    assert.match(String(capturedOtp), /^\d{6}$/)

    const verify = await request(app).post('/api/v1/auth/signup/verify-otp').send({
      email: partnerEmail,
      otp: capturedOtp,
    })
    assert.equal(verify.status, 200)

    const login = await request(app).post('/api/v1/auth/login').send({
      email: partnerEmail,
      password,
    })
    assert.equal(login.status, 200)
    assert.equal(login.body.user.role, 'PARTNER_APPLICANT')
    const partnerCookies = login.headers['set-cookie'] || []
    partnerSessionCookie = partnerCookies
      .filter((c) => c.startsWith('ghoomi_session=') || c.startsWith('XSRF-TOKEN='))
      .map((c) => c.split(';')[0])
    partnerXsrfToken = (partnerCookies.find((c) => c.startsWith('XSRF-TOKEN=')) || '')
      .split(';')[0]
      .split('=')[1] || ''

    const me = await request(app).get('/api/v1/auth/me').set('Cookie', partnerSessionCookie)
    assert.equal(me.status, 200)
    assert.equal(me.body.user.role, 'PARTNER_APPLICANT')

    const crossNotif = await request(app)
      .patch(`/api/v1/notifications/${notificationId}/read`)
      .set('Cookie', partnerSessionCookie)
      .set('X-XSRF-TOKEN', partnerXsrfToken)
      .send({})
    assert.equal(crossNotif.status, 404)
  })

  await t.test('4. Logout revokes session cookie and blocks subsequent dashboard /auth/me & /bookings requests', async () => {
    const logout = await request(app)
      .post('/api/v1/auth/logout')
      .set('Cookie', userSessionCookie)
      .set('X-XSRF-TOKEN', userXsrfToken)
    assert.equal(logout.status, 200)

    const meAfter = await request(app).get('/api/v1/auth/me').set('Cookie', userSessionCookie)
    assert.equal(meAfter.status, 401)

    const bookingsAfter = await request(app).get('/api/v1/bookings').set('Cookie', userSessionCookie)
    assert.equal(bookingsAfter.status, 401)
  })
})
