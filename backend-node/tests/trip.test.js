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
const Destination = require('../src/models/Destination')
const { Place } = require('../src/models/Place')
const { Trip } = require('../src/models/Trip')
const ItineraryDay = require('../src/models/ItineraryDay')
const { ItineraryItem } = require('../src/models/ItineraryItem')

const hasRealMongo =
  Boolean(env.mongodbUri) &&
  !env.mongodbUri.includes('YOUR_PASSWORD') &&
  !env.mongodbUri.includes('<db_password>')

function isoDaysFromNow(days) {
  const d = new Date(Date.now() + days * 24 * 60 * 60 * 1000)
  return d.toISOString().slice(0, 10)
}

test(
  'Phase 4 Trips & Itinerary Management (8 ported TripControllerTest suites + rebuild/reorder regressions)',
  { skip: !hasRealMongo },
  async (t) => {
    const dbStatus = await connectToDatabase()
    if (!dbStatus.connected) {
      throw new Error(`MongoDB connection required for trip tests: ${dbStatus.error}`)
    }

    const app = createApp()
    const runId = Date.now()
    const emailA = `trip.alice.${runId}@example.com`
    const emailB = `trip.bob.${runId}@example.com`
    const phoneA = `+9192${String(runId).slice(-8)}`
    const phoneB = `+9191${String(runId).slice(-8)}`
    const password = 'TripPassword@123'

    let userA
    let userB
    let cookieA
    let cookieB
    let sampleDest
    let samplePlace

    t.before(async () => {
      const passwordHash = await bcrypt.hash(password, 10)
      ;[userA, userB] = await User.create([
        {
          name: 'Trip Alice',
          email: emailA,
          phone: phoneA,
          passwordHash,
          accountType: 'traveller',
          role: 'USER',
          verificationStatus: 'VERIFIED',
          isActive: true,
        },
        {
          name: 'Trip Bob',
          email: emailB,
          phone: phoneB,
          passwordHash,
          accountType: 'traveller',
          role: 'USER',
          verificationStatus: 'VERIFIED',
          isActive: true,
        },
      ])

      sampleDest = await Destination.create({
        slug: `trip-goa-${runId}`,
        name: `Goa ${runId}`,
        stateRegion: 'Goa',
        countryCode: 'IN',
        active: true,
      })

      samplePlace = await Place.create({
        destination: sampleDest._id,
        name: 'Grand Island Scuba Intro',
        category: 'ACTIVITY',
        estimatedCostMinor: 250000,
        currency: 'INR',
        active: true,
      })

      const loginA = await request(app).post('/api/v1/auth/login').send({ email: emailA, password })
      const loginB = await request(app).post('/api/v1/auth/login').send({ email: emailB, password })
      assert.equal(loginA.status, 200)
      assert.equal(loginB.status, 200)
      cookieA = loginA.headers['set-cookie']
      cookieB = loginB.headers['set-cookie']
    })

    const xsrf = (cookies) => {
      const pair = (cookies || []).find((c) => c.startsWith('XSRF-TOKEN='))
      return pair ? pair.split(';')[0].split('=')[1] : ''
    }

    t.after(async () => {
      const ownerIds = [userA?._id, userB?._id].filter(Boolean)
      if (ownerIds.length > 0) {
        const trips = await Trip.find({ owner: { $in: ownerIds } }).select('_id').lean()
        const tripIds = trips.map((tr) => tr._id)
        if (tripIds.length > 0) {
          await ItineraryItem.deleteMany({ trip: { $in: tripIds } })
          await ItineraryDay.deleteMany({ trip: { $in: tripIds } })
          await Trip.deleteMany({ _id: { $in: tripIds } })
        }
        await User.deleteMany({ _id: { $in: ownerIds } })
      }
      if (samplePlace) await Place.deleteOne({ _id: samplePlace._id })
      if (sampleDest) await Destination.deleteOne({ _id: sampleDest._id })
      await mongoose.disconnect()
    })

    await t.test('1. Unauthenticated trip requests return 401', async () => {
      const getRes = await request(app).get('/api/v1/trips')
      assert.equal(getRes.status, 401)

      const postRes = await request(app).post('/api/v1/trips').send({
        title: 'Goa Trip',
        originLabel: 'Mumbai',
        destinationLabel: 'Goa',
        startDate: isoDaysFromNow(10),
        endDate: isoDaysFromNow(14),
      })
      assert.equal(postRes.status, 401)
    })

    await t.test('2. Create trip with 3-day scaffolding and retrieve single & list', async () => {
      const createRes = await request(app).post('/api/v1/trips').set('Cookie', cookieA).set('X-XSRF-TOKEN', xsrf(cookieA)).send({
        title: 'Goa Weekend Getaway',
        originLabel: 'Mumbai',
        destinationLabel: 'North Goa',
        destinationId: sampleDest._id.toString(),
        startDate: isoDaysFromNow(5),
        endDate: isoDaysFromNow(7),
        travelerCount: 2,
        planMode: 'COMFORT',
        targetBudgetMinor: 3500000,
        ownVehicle: true,
        alreadyHaveStay: false,
        preferences: { pace: 'RELAXED' },
      })

      assert.equal(createRes.status, 201)
      assert.equal(createRes.body.success, true)
      const created = createRes.body.data
      assert.equal(created.title, 'Goa Weekend Getaway')
      assert.equal(created.status, 'DRAFT')
      assert.equal(created.planMode, 'COMFORT')
      assert.equal(created.ownVehicle, true)
      assert.equal(created.alreadyHaveStay, false)
      assert.equal(created.days.length, 3)
      assert.equal(created.days[0].title, 'Day 1')
      assert.equal(created.days[1].title, 'Day 2')
      assert.equal(created.days[2].title, 'Day 3')

      const getOne = await request(app).get(`/api/v1/trips/${created.id}`).set('Cookie', cookieA)
      assert.equal(getOne.status, 200)
      assert.equal(getOne.body.data.id, created.id)
      assert.equal(getOne.body.data.days.length, 3)

      const getList = await request(app).get('/api/v1/trips').set('Cookie', cookieA)
      assert.equal(getList.status, 200)
      assert.ok(getList.body.data.some((tr) => tr.id === created.id))
    })

    await t.test('3. Tenant isolation prevents another user from reading, updating, or deleting trip (404)', async () => {
      const createRes = await request(app).post('/api/v1/trips').set('Cookie', cookieA).set('X-XSRF-TOKEN', xsrf(cookieA)).send({
        title: 'Alice Private Trip',
        originLabel: 'Delhi',
        destinationLabel: 'Manali',
        startDate: isoDaysFromNow(20),
        endDate: isoDaysFromNow(25),
      })
      assert.equal(createRes.status, 201)
      const aliceTripId = createRes.body.data.id

      const crossGet = await request(app).get(`/api/v1/trips/${aliceTripId}`).set('Cookie', cookieB)
      assert.equal(crossGet.status, 404)

      const crossPatch = await request(app)
        .patch(`/api/v1/trips/${aliceTripId}`)
        .set('Cookie', cookieB)
        .set('X-XSRF-TOKEN', xsrf(cookieB))
        .send({ title: 'Hacked Title' })
      assert.equal(crossPatch.status, 404)

      const crossDelete = await request(app)
        .delete(`/api/v1/trips/${aliceTripId}`)
        .set('Cookie', cookieB)
        .set('X-XSRF-TOKEN', xsrf(cookieB))
      assert.equal(crossDelete.status, 404)

      const bobList = await request(app).get('/api/v1/trips').set('Cookie', cookieB)
      assert.equal(bobList.status, 200)
      assert.equal(bobList.body.data.length, 0)
    })

    await t.test('4. Update trip & /preferences persists flags and status across reloads + safe date rebuild', async () => {
      const createRes = await request(app).post('/api/v1/trips').set('Cookie', cookieA).set('X-XSRF-TOKEN', xsrf(cookieA)).send({
        title: 'Draft Trip',
        originLabel: 'Bengaluru',
        destinationLabel: 'Ooty',
        startDate: isoDaysFromNow(10),
        endDate: isoDaysFromNow(12),
      })
      assert.equal(createRes.status, 201)
      const tripId = createRes.body.data.id

      const prefGet = await request(app).get(`/api/v1/trips/${tripId}/preferences`).set('Cookie', cookieA)
      assert.equal(prefGet.status, 200)

      const prefPut = await request(app)
        .put(`/api/v1/trips/${tripId}/preferences`)
        .set('Cookie', cookieA)
        .set('X-XSRF-TOKEN', xsrf(cookieA))
        .send({
          planMode: 'COMFORT',
          ownVehicle: true,
          alreadyHaveStay: true,
          targetBudgetMinor: 8000000,
        })
      assert.equal(prefPut.status, 200)
      assert.equal(prefPut.body.data.ownVehicle, true)
      assert.equal(prefPut.body.data.alreadyHaveStay, true)

      const putRes = await request(app)
        .put(`/api/v1/trips/${tripId}`)
        .set('Cookie', cookieA)
        .set('X-XSRF-TOKEN', xsrf(cookieA))
        .send({
          title: 'Updated Ooty Vacation',
          status: 'PLANNED',
          startDate: isoDaysFromNow(10),
          endDate: isoDaysFromNow(13), // Changed 3 -> 4 days triggers safe rebuild
        })
      assert.equal(putRes.status, 200)
      assert.equal(putRes.body.data.title, 'Updated Ooty Vacation')
      assert.equal(putRes.body.data.status, 'PLANNED')
      assert.equal(putRes.body.data.days.length, 4)

      const reload = await request(app).get(`/api/v1/trips/${tripId}`).set('Cookie', cookieA)
      assert.equal(reload.status, 200)
      assert.equal(reload.body.data.title, 'Updated Ooty Vacation')
      assert.equal(reload.body.data.status, 'PLANNED')
      assert.equal(reload.body.data.ownVehicle, true)
      assert.equal(reload.body.data.alreadyHaveStay, true)
      assert.equal(reload.body.data.days.length, 4)
    })

    await t.test('5. Optimistic locking rejects stale version with HTTP 409', async () => {
      const createRes = await request(app).post('/api/v1/trips').set('Cookie', cookieA).set('X-XSRF-TOKEN', xsrf(cookieA)).send({
        title: 'Versioned Trip',
        originLabel: 'Pune',
        destinationLabel: 'Mahabaleshwar',
        startDate: isoDaysFromNow(15),
        endDate: isoDaysFromNow(17),
      })
      assert.equal(createRes.status, 201)
      const tripId = createRes.body.data.id

      const stalePatch = await request(app)
        .patch(`/api/v1/trips/${tripId}`)
        .set('Cookie', cookieA)
        .set('X-XSRF-TOKEN', xsrf(cookieA))
        .send({ title: 'Stale Update', version: 999 })
      assert.equal(stalePatch.status, 409)
      assert.equal(stalePatch.body.code, 'VERSION_CONFLICT')
    })

    await t.test('6. Rejects backwards date range and > 60 day trips (400)', async () => {
      const backwards = await request(app).post('/api/v1/trips').set('Cookie', cookieA).set('X-XSRF-TOKEN', xsrf(cookieA)).send({
        title: 'Backwards Trip',
        originLabel: 'Delhi',
        destinationLabel: 'Agra',
        startDate: isoDaysFromNow(10),
        endDate: isoDaysFromNow(5),
      })
      assert.equal(backwards.status, 400)

      const tooLong = await request(app).post('/api/v1/trips').set('Cookie', cookieA).set('X-XSRF-TOKEN', xsrf(cookieA)).send({
        title: 'Mega Expedition',
        originLabel: 'Delhi',
        destinationLabel: 'Kanyakumari',
        startDate: isoDaysFromNow(5),
        endDate: isoDaysFromNow(70),
      })
      assert.equal(tooLong.status, 400)
    })

    await t.test('7. Delete trip cascades across days and items and returns 404 afterward', async () => {
      const createRes = await request(app).post('/api/v1/trips').set('Cookie', cookieA).set('X-XSRF-TOKEN', xsrf(cookieA)).send({
        title: 'To Delete',
        originLabel: 'Jaipur',
        destinationLabel: 'Udaipur',
        startDate: isoDaysFromNow(30),
        endDate: isoDaysFromNow(32),
      })
      assert.equal(createRes.status, 201)
      const tripId = createRes.body.data.id
      const dayId = createRes.body.data.days[0].id

      await request(app)
        .post(`/api/v1/trips/${tripId}/days/${dayId}/items`)
        .set('Cookie', cookieA)
        .set('X-XSRF-TOKEN', xsrf(cookieA))
        .send({ title: 'City Palace Stop', category: 'ATTRACTION', estimateMinor: 30000 })

      const delRes = await request(app).delete(`/api/v1/trips/${tripId}`).set('Cookie', cookieA).set('X-XSRF-TOKEN', xsrf(cookieA))
      assert.equal(delRes.status, 200)

      const afterGet = await request(app).get(`/api/v1/trips/${tripId}`).set('Cookie', cookieA)
      assert.equal(afterGet.status, 404)

      assert.equal(await ItineraryDay.countDocuments({ trip: tripId }), 0)
      assert.equal(await ItineraryItem.countDocuments({ trip: tripId }), 0)
    })

    await t.test('8. Add, list, reorder, link Place, guard cross-trip day, and delete itinerary items', async () => {
      const [tripARes, tripOtherRes] = await Promise.all([
        request(app).post('/api/v1/trips').set('Cookie', cookieA).set('X-XSRF-TOKEN', xsrf(cookieA)).send({
          title: 'Goa Vacation',
          originLabel: 'Mumbai',
          destinationLabel: 'Goa',
          startDate: isoDaysFromNow(15),
          endDate: isoDaysFromNow(17),
        }),
        request(app).post('/api/v1/trips').set('Cookie', cookieB).set('X-XSRF-TOKEN', xsrf(cookieB)).send({
          title: 'Bob Separate Trip',
          originLabel: 'Mumbai',
          destinationLabel: 'Pune',
          startDate: isoDaysFromNow(15),
          endDate: isoDaysFromNow(16),
        }),
      ])
      const tripId = tripARes.body.data.id
      const dayId = tripARes.body.data.days[0].id
      const bobDayId = tripOtherRes.body.data.days[0].id

      const item1Res = await request(app)
        .post(`/api/v1/trips/${tripId}/days/${dayId}/items`)
        .set('Cookie', cookieA)
        .set('X-XSRF-TOKEN', xsrf(cookieA))
        .send({
          placeId: samplePlace._id.toString(),
          title: 'Scuba Diving at Grand Island',
          category: 'ACTIVITY',
          estimateMinor: 250000,
          currency: 'INR',
        })
      assert.equal(item1Res.status, 201)
      assert.equal(item1Res.body.data.itemOrder, 1)
      assert.equal(item1Res.body.data.placeId, samplePlace._id.toString())
      const item1Id = item1Res.body.data.id

      const item2Res = await request(app)
        .post(`/api/v1/trips/${tripId}/days/${dayId}/items`)
        .set('Cookie', cookieA)
        .set('X-XSRF-TOKEN', xsrf(cookieA))
        .send({ title: 'Sunset Dinner', category: 'RESTAURANT', estimateMinor: 120000 })
      assert.equal(item2Res.status, 201)
      assert.equal(item2Res.body.data.itemOrder, 2)
      const item2Id = item2Res.body.data.id

      // Reorder item2 to position 1
      const reorderRes = await request(app)
        .patch(`/api/v1/trips/${tripId}/days/${dayId}/items/${item2Id}`)
        .set('Cookie', cookieA)
        .set('X-XSRF-TOKEN', xsrf(cookieA))
        .send({ itemOrder: 1 })
      assert.equal(reorderRes.status, 200)

      const listRes = await request(app)
        .get(`/api/v1/trips/${tripId}/days/${dayId}/items`)
        .set('Cookie', cookieA)
      assert.equal(listRes.status, 200)
      assert.equal(listRes.body.data.length, 2)
      assert.equal(listRes.body.data[0].id, item2Id)
      assert.equal(listRes.body.data[0].itemOrder, 1)
      assert.equal(listRes.body.data[1].id, item1Id)
      assert.equal(listRes.body.data[1].itemOrder, 2)

      // Day from another trip rejected (404)
      const mismatchedDay = await request(app)
        .get(`/api/v1/trips/${tripId}/days/${bobDayId}/items`)
        .set('Cookie', cookieA)
      assert.equal(mismatchedDay.status, 404)

      // Cross-user isolation
      const crossAdd = await request(app)
        .post(`/api/v1/trips/${tripId}/days/${dayId}/items`)
        .set('Cookie', cookieB)
        .set('X-XSRF-TOKEN', xsrf(cookieB))
        .send({ title: 'Intruder Item', category: 'OTHER' })
      assert.equal(crossAdd.status, 404)

      const crossDelete = await request(app)
        .delete(`/api/v1/trips/${tripId}/days/${dayId}/items/${item1Id}`)
        .set('Cookie', cookieB)
        .set('X-XSRF-TOKEN', xsrf(cookieB))
      assert.equal(crossDelete.status, 404)

      // Delete item2 cleanly and verify order compacted for item1
      const delItem = await request(app)
        .delete(`/api/v1/trips/${tripId}/days/${dayId}/items/${item2Id}`)
        .set('Cookie', cookieA)
        .set('X-XSRF-TOKEN', xsrf(cookieA))
      assert.equal(delItem.status, 200)

      const afterList = await request(app)
        .get(`/api/v1/trips/${tripId}/days/${dayId}/items`)
        .set('Cookie', cookieA)
      assert.equal(afterList.status, 200)
      assert.equal(afterList.body.data.length, 1)
      assert.equal(afterList.body.data[0].id, item1Id)
      assert.equal(afterList.body.data[0].itemOrder, 1)
    })
  }
)
