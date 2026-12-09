const test = require('node:test')
const assert = require('node:assert/strict')
const request = require('supertest')
const express = require('express')
const mongoose = require('mongoose')
const bcrypt = require('bcryptjs')

process.env.NODE_ENV = 'test'

const env = require('../src/config/env')
const { connectToDatabase } = require('../src/config/db')
const { createApp } = require('../src/app')
const { errorHandler } = require('../src/middleware/errorHandler')
const User = require('../src/models/User')
const Package = require('../src/models/Package')
const Booking = require('../src/models/Booking')
const Payment = require('../src/models/Payment')
const Review = require('../src/models/Review')
const Notification = require('../src/models/Notification')

const hasRealMongo =
  Boolean(env.mongodbUri) &&
  !env.mongodbUri.includes('YOUR_PASSWORD') &&
  !env.mongodbUri.includes('<db_password>')

test('errorHandler maps Mongoose CastError cleanly to HTTP 400', async () => {
  const mini = express()
  mini.get('/cast-err', (_req, _res, next) => {
    const err = new mongoose.Error.CastError('ObjectId', 'bad-id', '_id')
    next(err)
  })
  mini.use(errorHandler)

  const res = await request(mini).get('/cast-err')
  assert.equal(res.status, 400)
  assert.equal(res.body.success, false)
  assert.equal(res.body.message, 'Invalid resource identifier.')
})

test(
  'Stage A Hardening: Indexes, packageId validation, cancel happy path, GET /reviews, GET/POST /payments',
  { skip: !hasRealMongo },
  async (t) => {
    const dbStatus = await connectToDatabase()
    if (!dbStatus.connected) {
      throw new Error(`MongoDB connection required for Stage A tests: ${dbStatus.error}`)
    }

    const app = createApp()
    const stamp = Date.now()
    const emailA = `stagea.a.${stamp}@example.com`
    const emailB = `stagea.b.${stamp}@example.com`
    const phoneA = `+9191${String(stamp).slice(-8)}`
    const phoneB = `+9190${String(stamp).slice(-8)}`
    const password = 'StageAPass@123'
    const pkgSlug = `stagea-pkg-${stamp}`

    let userA
    let userB
    let cookieA
    let cookieB
    let seededPkg

    t.after(async () => {
      if (userA || userB) {
        const ids = [userA?._id, userB?._id].filter(Boolean)
        await Promise.all([
          Payment.deleteMany({ user: { $in: ids } }),
          Booking.deleteMany({ user: { $in: ids } }),
          Review.deleteMany({ user: { $in: ids } }),
          Notification.deleteMany({ user: { $in: ids } }),
          User.deleteMany({ _id: { $in: ids } }),
        ])
      }
      if (seededPkg) {
        await Package.deleteOne({ _id: seededPkg._id })
      }
      await mongoose.disconnect()
    })

    const passwordHash = await bcrypt.hash(password, 10)
    ;[userA, userB] = await User.create([
      {
        name: 'Stage A User A',
        email: emailA,
        phone: phoneA,
        passwordHash,
        accountType: 'traveller',
        role: 'USER',
        verificationStatus: 'VERIFIED',
        isActive: true,
      },
      {
        name: 'Stage A User B',
        email: emailB,
        phone: phoneB,
        passwordHash,
        accountType: 'traveller',
        role: 'USER',
        verificationStatus: 'VERIFIED',
        isActive: true,
      },
    ])

    seededPkg = await Package.create({
      slug: pkgSlug,
      title: 'Stage A Heritage Circuit',
      category: 'tour',
      destination: 'Jaipur',
      durationDays: 3,
      estimatedPriceInr: 12000,
      availabilityMode: 'PLANNING_ONLY',
      isActive: true,
    })

    const loginA = await request(app).post('/api/v1/auth/login').send({ email: emailA, password })
    const loginB = await request(app).post('/api/v1/auth/login').send({ email: emailB, password })
    assert.equal(loginA.status, 200)
    assert.equal(loginB.status, 200)
    cookieA = loginA.headers['set-cookie']
    cookieB = loginB.headers['set-cookie']
    const xsrf = (cookies) => {
      const pair = (cookies || []).find((c) => c.startsWith('XSRF-TOKEN='))
      return pair ? pair.split(';')[0].split('=')[1] : ''
    }

    await t.test('DB-01: Redundant Notification user_1 index removed and query/sort indexes exist', async () => {
      const notifIdxs = await mongoose.connection.db.collection('notifications').indexes()
      assert.equal(notifIdxs.some((i) => i.name === 'user_1'), false)
      assert.ok(notifIdxs.some((i) => i.key.user === 1 && i.key.createdAt === -1))

      const bookingIdxs = await mongoose.connection.db.collection('bookings').indexes()
      assert.ok(bookingIdxs.some((i) => i.key.user === 1 && i.key.createdAt === -1))
      assert.ok(bookingIdxs.some((i) => i.key.packageId === 1))

      const pkgIdxs = await mongoose.connection.db.collection('packages').indexes()
      assert.ok(pkgIdxs.some((i) => i.key.isActive === 1 && i.key.category === 1 && i.key.createdAt === -1))
      assert.equal(seededPkg.estimatedPriceMinor, 1200000)

      const paymentIdxs = await mongoose.connection.db.collection('payments').indexes()
      assert.ok(paymentIdxs.some((i) => i.key.user === 1 && i.key.createdAt === -1))

      const reviewIdxs = await mongoose.connection.db.collection('reviews').indexes()
      assert.ok(reviewIdxs.some((i) => i.key.packageId === 1 && i.key.createdAt === -1))

      const contactIdxs = await mongoose.connection.db.collection('contact_messages').indexes()
      assert.ok(contactIdxs.some((i) => i.key.status === 1 && i.key.createdAt === -1))

      const userIdxs = await mongoose.connection.db.collection('users').indexes()
      assert.ok(userIdxs.some((i) => i.key.isActive === 1 && i.key.role === 1))
    })

    await t.test('DB-02: Invalid/missing packageId returns 400/404 on bookings and reviews', async () => {
      const fakeId = new mongoose.Types.ObjectId().toString()

      const badBookingPkg = await request(app).post('/api/v1/bookings').set('Cookie', cookieA).set('X-XSRF-TOKEN', xsrf(cookieA)).send({
        packageId: 'not-an-object-id',
        serviceName: 'Jaipur Tour',
        destination: 'Jaipur',
        travelDate: '2027-02-10',
      })
      assert.equal(badBookingPkg.status, 400)

      const missingBookingPkg = await request(app).post('/api/v1/bookings').set('Cookie', cookieA).set('X-XSRF-TOKEN', xsrf(cookieA)).send({
        packageId: fakeId,
        serviceName: 'Jaipur Tour',
        destination: 'Jaipur',
        travelDate: '2027-02-10',
      })
      assert.equal(missingBookingPkg.status, 404)

      const badReviewPkg = await request(app).post('/api/v1/reviews').set('Cookie', cookieA).set('X-XSRF-TOKEN', xsrf(cookieA)).send({
        packageId: 'invalid-id',
        destinationOrService: 'Jaipur Tour',
        rating: 5,
        comment: 'Great tour plan!',
      })
      assert.equal(badReviewPkg.status, 400)

      const missingReviewPkg = await request(app).post('/api/v1/reviews').set('Cookie', cookieA).set('X-XSRF-TOKEN', xsrf(cookieA)).send({
        packageId: fakeId,
        destinationOrService: 'Jaipur Tour',
        rating: 5,
        comment: 'Great tour plan!',
      })
      assert.equal(missingReviewPkg.status, 404)
    })

    let cancellableBooking
    await t.test('NODE-06: PATCH /api/v1/bookings/:id/cancel happy path & isolation', async () => {
      const createRes = await request(app).post('/api/v1/bookings').set('Cookie', cookieA).set('X-XSRF-TOKEN', xsrf(cookieA)).send({
        packageId: seededPkg._id.toString(),
        serviceName: seededPkg.title,
        serviceCategory: 'tour',
        destination: 'Jaipur',
        travelDate: '2027-03-15',
        travellerCount: 2,
      })
      assert.equal(createRes.status, 201)
      cancellableBooking = createRes.body.booking

      const crossCancel = await request(app)
        .patch(`/api/v1/bookings/${cancellableBooking._id}/cancel`)
        .set('Cookie', cookieB)
        .set('X-XSRF-TOKEN', xsrf(cookieB))
      assert.equal(crossCancel.status, 403)

      const cancelOk = await request(app)
        .patch(`/api/v1/bookings/${cancellableBooking._id}/cancel`)
        .set('Cookie', cookieA)
        .set('X-XSRF-TOKEN', xsrf(cookieA))
      assert.equal(cancelOk.status, 200)
      assert.equal(cancelOk.body.booking.status, 'CANCELLED')
    })

    await t.test('NODE-08: GET /api/v1/reviews returns newly submitted public review', async () => {
      const createRev = await request(app).post('/api/v1/reviews').set('Cookie', cookieA).set('X-XSRF-TOKEN', xsrf(cookieA)).send({
        packageId: seededPkg._id.toString(),
        destinationOrService: `Jaipur StageA ${stamp}`,
        rating: 5,
        title: 'Clean public feed',
        comment: 'Verified public review retrieval endpoint.',
      })
      assert.equal(createRev.status, 201)

      const listRev = await request(app).get('/api/v1/reviews')
      assert.equal(listRev.status, 200)
      assert.equal(listRev.body.success, true)
      assert.ok(Array.isArray(listRev.body.reviews))
      const found = listRev.body.reviews.find((r) => r.destinationOrService === `Jaipur StageA ${stamp}`)
      assert.ok(found)
      assert.equal(found.authorName, 'Stage A User A')
    })

    await t.test('NODE-07: GET /api/v1/payments owner-scoped list & POST 503 payment guard', async () => {
      const unauthGet = await request(app).get('/api/v1/payments')
      assert.equal(unauthGet.status, 401)

      const unauthPost = await request(app).post('/api/v1/payments').send({ bookingId: cancellableBooking._id })
      assert.equal(unauthPost.status, 401)

      const postGuard = await request(app)
        .post('/api/v1/payments')
        .set('Cookie', cookieA)
        .set('X-XSRF-TOKEN', xsrf(cookieA))
        .send({ bookingId: cancellableBooking._id })
      assert.equal(postGuard.status, 503)

      await Payment.create({
        user: userA._id,
        booking: cancellableBooking._id,
        transactionRef: `TX-STAGEA-${stamp}`,
        gateway: 'DISABLED',
        amountPaise: 1200000,
        currency: 'INR',
        status: 'INITIATED',
      })

      const listA = await request(app).get('/api/v1/payments').set('Cookie', cookieA)
      assert.equal(listA.status, 200)
      assert.equal(listA.body.payments.length, 1)
      assert.equal(listA.body.payments[0].amountPaise, 1200000)

      const listB = await request(app).get('/api/v1/payments').set('Cookie', cookieB)
      assert.equal(listB.status, 200)
      assert.equal(listB.body.payments.length, 0)
    })
  }
)
