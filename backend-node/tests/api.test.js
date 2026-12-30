const test = require('node:test')
const assert = require('node:assert/strict')
const request = require('supertest')
const mongoose = require('mongoose')

process.env.NODE_ENV = 'test'

const env = require('../src/config/env')
const { connectToDatabase, getDatabaseStatus } = require('../src/config/db')
const { createApp } = require('../src/app')
const { setMailTransporterForTests } = require('../src/utils/mailer')
const User = require('../src/models/User')
const Booking = require('../src/models/Booking')
const ContactMessage = require('../src/models/ContactMessage')
const Review = require('../src/models/Review')
const Notification = require('../src/models/Notification')

const hasRealMongo =
  Boolean(env.mongodbUri) &&
  !env.mongodbUri.includes('YOUR_PASSWORD') &&
  !env.mongodbUri.includes('<db_password>')

test('MongoDB connection failure handling returns graceful error and 503', async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect()
  }
  const res = await connectToDatabase('mongodb+srv://YOUR_DB_USER:YOUR_PASSWORD@YOUR_CLUSTER.mongodb.net/ghoomi_db')
  assert.equal(res.connected, false)
  assert.ok(res.error)

  const app = createApp()
  const health = await request(app).get('/api/v1/health')
  assert.equal(health.status, 503)
  assert.equal(health.body.success, false)
  assert.equal(health.body.data.database.connected, false)

  const reg = await request(app).post('/api/v1/auth/register').send({
    name: 'Test User',
    email: 'test@example.com',
    phone: '9876543210',
    password: 'Password@123',
  })
  assert.equal(reg.status, 503)
  assert.equal(reg.body.success, false)
})

test('Live MongoDB Atlas end-to-end suite (requires valid MONGODB_URI in backend-node/.env)', { skip: !hasRealMongo }, async (t) => {
  const runId = Date.now()
  const emailA = `ghoomi.test.a.${runId}@example.com`
  const phoneA = `98${String(runId).slice(-8)}`
  const emailB = `ghoomi.test.b.${runId}@example.com`
  const phoneB = `97${String(runId).slice(-8)}`
  const updatedEmailA = `ghoomi.test.a.updated.${runId}@example.com`
  const password = 'Ghoomi@2026!'
  const newPassword = 'GhoomiUpdated@2026!'

  let app
  let cookieA
  let cookieB
  let userAId
  let bookingId
  let capturedOtp = null

  t.before(async () => {
    const conn = await connectToDatabase()
    assert.equal(conn.connected, true, `Expected Atlas connection to succeed: ${conn.error}`)
    assert.equal(getDatabaseStatus().dbName, 'ghoomi_db')
    app = createApp()

    setMailTransporterForTests({
      async sendMail(opts) {
        const match = String(opts.text || '').match(/\b(\d{6})\b/)
        capturedOtp = match ? match[1] : null
        return { messageId: `test-${runId}` }
      },
    })
  })

  t.after(async () => {
    setMailTransporterForTests(null)
    if (mongoose.connection.readyState === 1) {
      await Booking.deleteMany({ customerEmail: { $in: [emailA, updatedEmailA, emailB] } })
      await ContactMessage.deleteMany({ email: { $in: [emailA, updatedEmailA, `guest.${runId}@example.com`] } })
      const testUsers = await User.find({ email: { $in: [emailA, updatedEmailA, emailB] } })
        .select('_id')
        .lean()
      const testUserIds = testUsers.map((u) => u._id)
      if (userAId && !testUserIds.some((id) => id.equals(userAId))) {
        testUserIds.push(userAId)
      }
      if (testUserIds.length > 0) {
        await Review.deleteMany({ user: { $in: testUserIds } })
        await Notification.deleteMany({ user: { $in: testUserIds } })
      }
      await User.deleteMany({ email: { $in: [emailA, updatedEmailA, emailB] } })
      await mongoose.disconnect()
    }
  })

  await t.test('1. New user registration sends signup OTP, stores pending user with hashed password, and activates after verification', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'Satyam Test',
      email: `  ${emailA.toUpperCase()} `,
      phone: phoneA,
      password,
      accountType: 'traveller',
    })
    assert.equal(res.status, 201)
    assert.equal(res.body.success, true)
    assert.equal(res.body.requiresVerification, true)
    assert.equal(res.body.user.email, emailA)
    assert.equal(res.body.user.phone, `+91${phoneA}`)
    assert.equal(res.body.user.isActive, false)
    assert.equal(res.body.user.verificationStatus, 'PENDING_EMAIL')
    assert.equal(res.body.user.passwordHash, undefined)
    assert.equal(res.headers['set-cookie'], undefined)
    assert.match(String(capturedOtp), /^\d{6}$/)
    userAId = res.body.user.id

    const dbUser = await User.findById(userAId).select('+passwordHash').lean()
    assert.ok(dbUser)
    assert.notEqual(dbUser.passwordHash, password)

    const verify = await request(app).post('/api/v1/auth/signup/verify-otp').send({
      email: emailA,
      otp: capturedOtp,
    })
    assert.equal(verify.status, 200)
    assert.equal(verify.body.user.isActive, true)
    assert.equal(verify.body.user.verificationStatus, 'VERIFIED')
  })

  await t.test('2. Duplicate email registration is blocked', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'Duplicate Email',
      email: emailA.toUpperCase(),
      phone: '9999988888',
      password,
    })
    assert.equal(res.status, 409)
    assert.equal(res.body.success, false)
    assert.equal(res.body.message, 'You are already registered. Please login.')
  })

  await t.test('3. Duplicate mobile registration is blocked', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'Duplicate Phone',
      email: `other.${runId}@example.com`,
      phone: `+91${phoneA}`,
      password,
    })
    assert.equal(res.status, 409)
    assert.equal(res.body.success, false)
    assert.equal(res.body.message, 'You are already registered. Please login.')
  })

  await t.test('4 & 5. Login succeeds with valid credentials and fails with invalid password', async () => {
    const bad = await request(app).post('/api/v1/auth/login').send({
      email: emailA,
      password: 'WrongPassword@1',
      rememberMe: false,
    })
    assert.equal(bad.status, 401)
    assert.equal(bad.body.message, 'Invalid email or password.')

    const good = await request(app).post('/api/v1/auth/login').send({
      email: emailA,
      password,
      rememberMe: true,
    })
    assert.equal(good.status, 200)
    assert.equal(good.body.message, 'Login successful!')
    cookieA = good.headers['set-cookie']
  })

  const xsrf = (cookies) => {
    const pair = (cookies || []).find((c) => c.startsWith('XSRF-TOKEN='))
    return pair ? pair.split(';')[0].split('=')[1] : ''
  }

  await t.test('6, 7 & 8. Forgot password, OTP verification, and password reset', async () => {
    const forgot = await request(app).post('/api/v1/auth/password/forgot').send({ email: emailA })
    assert.equal(forgot.status, 200)
    assert.match(String(capturedOtp), /^\d{6}$/)

    const verify = await request(app).post('/api/v1/auth/password/verify-otp').send({
      email: emailA,
      otp: capturedOtp,
    })
    assert.equal(verify.status, 200)
    const resetCookie = verify.headers['set-cookie']
    assert.ok(resetCookie)

    const reset = await request(app)
      .post('/api/v1/auth/password/reset')
      .set('Cookie', resetCookie)
      .set('X-XSRF-TOKEN', xsrf(resetCookie))
      .send({ newPassword })
    assert.equal(reset.status, 200)

    const relogin = await request(app).post('/api/v1/auth/login').send({
      email: emailA,
      password: newPassword,
      rememberMe: false,
    })
    assert.equal(relogin.status, 200)
    cookieA = relogin.headers['set-cookie']
  })

  await t.test('9 & 10. Existing user profile update persists on same record; unregistered update rejected', async () => {
    const unauth = await request(app).put('/api/v1/users/profile').send({ name: 'Hacker' })
    assert.equal(unauth.status, 401)
    assert.equal(unauth.body.message, 'Please register or login first.')

    const update = await request(app)
      .put('/api/v1/users/profile')
      .set('Cookie', cookieA)
      .set('X-XSRF-TOKEN', xsrf(cookieA))
      .send({
        name: 'Satyam Mishra Updated',
        email: emailA,
        preferences: { preferredCity: 'Jaipur', travelStyle: 'adventure' },
      })
    assert.equal(update.status, 200)
    assert.equal(update.body.message, 'Data updated successfully!')
    assert.equal(update.body.user.id, userAId)
    assert.equal(update.body.user.email, emailA)
    assert.equal(update.body.user.preferences.preferredCity, 'Jaipur')

    const count = await User.countDocuments({ _id: userAId })
    assert.equal(count, 1)
  })

  await t.test('11, 12 & 15. Booking submission, duplicate booking block, and cross-user access rejection', async () => {
    const regB = await request(app).post('/api/v1/auth/register').send({
      name: 'User B',
      email: emailB,
      phone: phoneB,
      password,
    })
    assert.equal(regB.status, 201)
    const verifyB = await request(app).post('/api/v1/auth/signup/verify-otp').send({
      email: emailB,
      otp: capturedOtp,
    })
    assert.equal(verifyB.status, 200)
    const loginB = await request(app).post('/api/v1/auth/login').send({
      email: emailB,
      password,
    })
    assert.equal(loginB.status, 200)
    cookieB = loginB.headers['set-cookie']

    const futureTravelDate = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
    const payload = {
      serviceName: 'Kashmir Alpine Escape',
      serviceCategory: 'holiday',
      customerName: 'Satyam Mishra Updated',
      customerEmail: emailA,
      customerPhone: phoneA,
      travelDate: futureTravelDate,
      pickupLocation: 'Delhi',
      destination: 'Srinagar',
      travellerCount: 2,
      idempotencyKey: `idem-${runId}`,
    }

    const created = await request(app)
      .post('/api/v1/bookings')
      .set('Cookie', cookieA)
      .set('X-XSRF-TOKEN', xsrf(cookieA))
      .send(payload)
    assert.equal(created.status, 201)
    assert.equal(created.body.message, 'Booking submitted successfully!')
    bookingId = created.body.booking._id

    const replay = await request(app)
      .post('/api/v1/bookings')
      .set('Cookie', cookieA)
      .set('X-XSRF-TOKEN', xsrf(cookieA))
      .send(payload)
    assert.equal(replay.status, 200)
    assert.equal(replay.body.idempotentReplay, true)
    assert.equal(replay.body.booking._id, bookingId)

    const mismatchKey = await request(app)
      .post('/api/v1/bookings')
      .set('Cookie', cookieA)
      .set('X-XSRF-TOKEN', xsrf(cookieA))
      .send({ ...payload, destination: 'Leh', travellerCount: 3 })
    assert.equal(mismatchKey.status, 409)
    assert.equal(mismatchKey.body.code, 'IDEMPOTENCY_KEY_MISMATCH')

    const dupWithoutSameKey = await request(app)
      .post('/api/v1/bookings')
      .set('Cookie', cookieA)
      .set('X-XSRF-TOKEN', xsrf(cookieA))
      .send({ ...payload, idempotencyKey: `idem-other-${runId}` })
    assert.equal(dupWithoutSameKey.status, 409)

    const crossRead = await request(app).get(`/api/v1/bookings/${bookingId}`).set('Cookie', cookieB)
    assert.equal(crossRead.status, 403)
  })

  await t.test('13 & 14. Guest contact form and authenticated review submission save to Atlas', async () => {
    const contactRes = await request(app).post('/api/v1/contact').send({
      name: 'Guest Traveller',
      email: `guest.${runId}@example.com`,
      phone: '9876501234',
      subject: 'Trip inquiry',
      message: 'Looking for family packages to Himachal.',
    })
    assert.equal(contactRes.status, 201)

    const reviewRes = await request(app)
      .post('/api/v1/reviews')
      .set('Cookie', cookieA)
      .set('X-XSRF-TOKEN', xsrf(cookieA))
      .send({
        destinationOrService: 'Kashmir Alpine Escape',
        rating: 5,
        title: 'Smooth booking flow',
        comment: 'Great experience planning our winter trip.',
      })
    assert.equal(reviewRes.status, 201)
  })

  await t.test('16 & 17. Data persists across reconnect (simulated server restart)', async () => {
    await mongoose.disconnect()
    const reconnected = await connectToDatabase()
    assert.equal(reconnected.connected, true)

    const persistedUser = await User.findById(userAId).lean()
    const persistedBooking = await Booking.findById(bookingId).lean()
    assert.equal(persistedUser.name, 'Satyam Mishra Updated')
    assert.equal(persistedBooking.destination, 'Srinagar')
  })
})
