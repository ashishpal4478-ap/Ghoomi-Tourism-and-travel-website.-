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
const Package = require('../src/models/Package')
const ContactMessage = require('../src/models/ContactMessage')
const Destination = require('../src/models/Destination')
const { Place } = require('../src/models/Place')
const { Trip } = require('../src/models/Trip')
const ItineraryDay = require('../src/models/ItineraryDay')
const { ItineraryItem } = require('../src/models/ItineraryItem')
const { SavedTraveller } = require('../src/models/SavedTraveller')
const EmergencyContact = require('../src/models/EmergencyContact')
const { TripBudgetItem } = require('../src/models/TripBudgetItem')
const AuditLog = require('../src/models/AuditLog')
const { computeTripBudgetSummary } = require('../src/utils/budgetCalc')

const hasRealMongo =
  Boolean(env.mongodbUri) &&
  !env.mongodbUri.includes('YOUR_PASSWORD') &&
  !env.mongodbUri.includes('<db_password>')

function isoDaysFromNow(days) {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
}

test('computeTripBudgetSummary computes exact deterministic integer paise totals without floats', () => {
  const trip = {
    _id: new mongoose.Types.ObjectId(),
    currency: 'INR',
    travelerCount: 3,
    targetBudgetMinor: 1000000,
  }
  const budgetItems = [
    {
      _id: new mongoose.Types.ObjectId(),
      trip: trip._id,
      category: 'STAY',
      label: 'Hotel Nights',
      amountMinor: 150025,
      quantity: 2,
      basis: 'PER_NIGHT',
      currency: 'INR',
      notes: '',
      sourceType: 'MANUAL',
    },
    {
      _id: new mongoose.Types.ObjectId(),
      trip: trip._id,
      category: 'FOOD',
      label: 'Group Meals',
      amountMinor: 50050,
      quantity: 3,
      basis: 'PER_PERSON',
      currency: 'INR',
      notes: '',
      sourceType: 'MANUAL',
    },
  ]
  const itineraryItems = [{ estimateMinor: 199800 }]

  const summary = computeTripBudgetSummary(trip, budgetItems, itineraryItems)
  assert.equal(summary.manualTotalMinor, 450200)
  assert.equal(summary.itineraryEstimatedMinor, 199800)
  assert.equal(summary.combinedPlannedMinor, 650000)
  assert.equal(summary.remainingBudgetMinor, 350000)
  assert.equal(summary.isOverTarget, false)
  assert.equal(summary.perPersonFloorMinor, 216666)
  assert.equal(summary.byCategory.STAY, 300050)
  assert.equal(summary.byCategory.FOOD, 150150)
})

test(
  'Phase 5 Profile Extensions, Deterministic Budget, Packages/Contact, Safety/Admin & Provider Registry',
  { skip: !hasRealMongo },
  async (t) => {
    const dbStatus = await connectToDatabase()
    if (!dbStatus.connected) {
      throw new Error(`MongoDB connection required for Phase 5 tests: ${dbStatus.error}`)
    }

    const app = createApp()
    const runId = Date.now()
    const emailA = `p5.alice.${runId}@example.com`
    const emailB = `p5.bob.${runId}@example.com`
    const adminEmail = `p5.admin.${runId}@example.com`
    const phoneA = `+9189${String(runId).slice(-8)}`
    const phoneB = `+9188${String(runId).slice(-8)}`
    const adminPhone = `+9187${String(runId).slice(-8)}`
    const password = 'Phase5Pass@123'
    const pkgSlug = `p5-pkg-${runId}`
    const destSlug = `p5-dest-${runId}`

    let userA
    let userB
    let adminUser
    let cookieA
    let cookieB
    let cookieAdmin
    let pkgDoc
    let destDoc
    let placeDoc

    t.before(async () => {
      const passwordHash = await bcrypt.hash(password, 10)
      ;[userA, userB, adminUser] = await User.create([
        {
          name: 'Phase5 Alice',
          email: emailA,
          phone: phoneA,
          passwordHash,
          accountType: 'traveller',
          role: 'USER',
          verificationStatus: 'VERIFIED',
          isActive: true,
        },
        {
          name: 'Phase5 Bob',
          email: emailB,
          phone: phoneB,
          passwordHash,
          accountType: 'traveller',
          role: 'USER',
          verificationStatus: 'VERIFIED',
          isActive: true,
        },
        {
          name: 'Phase5 Admin',
          email: adminEmail,
          phone: adminPhone,
          passwordHash,
          accountType: 'traveller',
          role: 'ADMIN',
          verificationStatus: 'VERIFIED',
          isActive: true,
        },
      ])

      pkgDoc = await Package.create({
        slug: pkgSlug,
        title: 'Phase5 Kashmir Escape',
        category: 'holiday',
        destination: 'Srinagar',
        durationDays: 5,
        estimatedPriceInr: 28500,
        availabilityMode: 'PLANNING_ONLY',
        isActive: true,
      })

      destDoc = await Destination.create({
        slug: destSlug,
        name: `Udaipur ${runId}`,
        stateRegion: 'Rajasthan',
        countryCode: 'IN',
        active: true,
      })

      placeDoc = await Place.create({
        destination: destDoc._id,
        name: 'City Palace Courtyard',
        category: 'ATTRACTION',
        estimatedCostMinor: 35000,
        currency: 'INR',
        active: true,
      })

      const [resA, resB, resAdmin] = await Promise.all([
        request(app).post('/api/v1/auth/login').send({ email: emailA, password }),
        request(app).post('/api/v1/auth/login').send({ email: emailB, password }),
        request(app).post('/api/v1/auth/login').send({ email: adminEmail, password }),
      ])
      assert.equal(resA.status, 200)
      assert.equal(resB.status, 200)
      assert.equal(resAdmin.status, 200)
      cookieA = resA.headers['set-cookie']
      cookieB = resB.headers['set-cookie']
      cookieAdmin = resAdmin.headers['set-cookie']
    })

    const xsrf = (cookies) => {
      const pair = (cookies || []).find((c) => c.startsWith('XSRF-TOKEN='))
      return pair ? pair.split(';')[0].split('=')[1] : ''
    }

    t.after(async () => {
      const userIds = [userA?._id, userB?._id, adminUser?._id].filter(Boolean)
      const trips = await Trip.find({ owner: { $in: userIds } }).select('_id').lean()
      const tripIds = trips.map((tr) => tr._id)

      await Promise.all([
        TripBudgetItem.deleteMany({ owner: { $in: userIds } }),
        ItineraryItem.deleteMany({ trip: { $in: tripIds } }),
        ItineraryDay.deleteMany({ trip: { $in: tripIds } }),
        Trip.deleteMany({ _id: { $in: tripIds } }),
        SavedTraveller.deleteMany({ owner: { $in: userIds } }),
        EmergencyContact.deleteMany({ owner: { $in: userIds } }),
        ContactMessage.deleteMany({ user: { $in: userIds } }),
        AuditLog.deleteMany({ actor: { $in: userIds } }),
        User.deleteMany({ _id: { $in: userIds } }),
      ])
      if (pkgDoc) await Package.deleteOne({ _id: pkgDoc._id })
      if (placeDoc) await Place.deleteOne({ _id: placeDoc._id })
      if (destDoc) await Destination.deleteOne({ _id: destDoc._id })
      await mongoose.disconnect()
    })

    await t.test('P5-01: SavedTraveller & EmergencyContact CRUD enforces owner isolation and reset on phone edit', async () => {
      const unauth = await request(app).get('/api/v1/users/travellers')
      assert.equal(unauth.status, 401)

      const createTrav = await request(app)
        .post('/api/v1/users/travellers')
        .set('Cookie', cookieA)
        .set('X-XSRF-TOKEN', xsrf(cookieA))
        .send({ fullName: 'Aarav Sharma', ageCategory: 'CHILD', notes: 'Window seat preference' })
      assert.equal(createTrav.status, 201)
      const travId = createTrav.body.data.id

      const crossTrav = await request(app)
        .patch(`/api/v1/users/travellers/${travId}`)
        .set('Cookie', cookieB)
        .set('X-XSRF-TOKEN', xsrf(cookieB))
        .send({ fullName: 'Tampered Name' })
      assert.equal(crossTrav.status, 404)

      const listBTrav = await request(app).get('/api/v1/users/travellers').set('Cookie', cookieB)
      assert.equal(listBTrav.status, 200)
      assert.equal(listBTrav.body.data.length, 0)

      const updateTrav = await request(app)
        .patch(`/api/v1/users/travellers/${travId}`)
        .set('Cookie', cookieA)
        .set('X-XSRF-TOKEN', xsrf(cookieA))
        .send({ ageCategory: 'ADULT' })
      assert.equal(updateTrav.status, 200)
      assert.equal(updateTrav.body.data.ageCategory, 'ADULT')

      const createContact = await request(app)
        .post('/api/v1/users/emergency-contacts')
        .set('Cookie', cookieA)
        .set('X-XSRF-TOKEN', xsrf(cookieA))
        .send({ contactName: 'Priya Sharma', contactPhoneE164: '9876543210', relationshipLabel: 'Mother' })
      assert.equal(createContact.status, 201)
      assert.equal(createContact.body.data.contactPhoneE164, '+919876543210')
      const contactId = createContact.body.data.id

      await EmergencyContact.updateOne({ _id: contactId }, { $set: { verifiedAt: new Date() } })

      const updateContact = await request(app)
        .put(`/api/v1/users/emergency-contacts/${contactId}`)
        .set('Cookie', cookieA)
        .set('X-XSRF-TOKEN', xsrf(cookieA))
        .send({ contactPhoneE164: '9876509999' })
      assert.equal(updateContact.status, 200)
      assert.equal(updateContact.body.data.verifiedAt, null)

      const crossDelContact = await request(app)
        .delete(`/api/v1/users/emergency-contacts/${contactId}`)
        .set('Cookie', cookieB)
        .set('X-XSRF-TOKEN', xsrf(cookieB))
      assert.equal(crossDelContact.status, 404)

      assert.equal(
        (await request(app).delete(`/api/v1/users/travellers/${travId}`).set('Cookie', cookieA).set('X-XSRF-TOKEN', xsrf(cookieA))).status,
        200
      )
      assert.equal(
        (await request(app).delete(`/api/v1/users/emergency-contacts/${contactId}`).set('Cookie', cookieA).set('X-XSRF-TOKEN', xsrf(cookieA))).status,
        200
      )
    })

    await t.test('P5-02: Trip Budget Engine CRUD validates integers, computes totals, isolates owners, and cascades on delete', async () => {
      const tripRes = await request(app)
        .post('/api/v1/trips')
        .set('Cookie', cookieA)
        .set('X-XSRF-TOKEN', xsrf(cookieA))
        .send({
        title: 'Budgeted Rajasthan',
        originLabel: 'Delhi',
        destinationLabel: 'Udaipur',
        startDate: isoDaysFromNow(8),
        endDate: isoDaysFromNow(10),
        travelerCount: 2,
        targetBudgetMinor: 1000000,
      })
      const tripId = tripRes.body.data.id
      const dayId = tripRes.body.data.days[0].id

      await request(app)
        .post(`/api/v1/trips/${tripId}/days/${dayId}/items`)
        .set('Cookie', cookieA)
        .set('X-XSRF-TOKEN', xsrf(cookieA))
        .send({ title: 'Boat Ride', category: 'ACTIVITY', estimateMinor: 100000 })

      const floatRejected = await request(app)
        .post(`/api/v1/trips/${tripId}/budget`)
        .set('Cookie', cookieA)
        .set('X-XSRF-TOKEN', xsrf(cookieA))
        .send({ category: 'FOOD', label: 'Snacks', amountMinor: 150.75, quantity: 1 })
      assert.equal(floatRejected.status, 400)

      const addBudget = await request(app)
        .post(`/api/v1/trips/${tripId}/budget`)
        .set('Cookie', cookieA)
        .set('X-XSRF-TOKEN', xsrf(cookieA))
        .send({ category: 'STAY', label: 'Heritage Haveli', amountMinor: 300000, quantity: 2, basis: 'PER_NIGHT' })
      assert.equal(addBudget.status, 201)
      assert.equal(addBudget.body.data.manualTotalMinor, 600000)
      assert.equal(addBudget.body.data.itineraryEstimatedMinor, 100000)
      assert.equal(addBudget.body.data.combinedPlannedMinor, 700000)
      assert.equal(addBudget.body.data.remainingBudgetMinor, 300000)
      assert.equal(addBudget.body.data.perPersonFloorMinor, 350000)
      const budgetItemId = addBudget.body.createdItemId

      const crossGet = await request(app).get(`/api/v1/trips/${tripId}/budget`).set('Cookie', cookieB)
      assert.equal(crossGet.status, 404)

      const patchBudget = await request(app)
        .patch(`/api/v1/trips/${tripId}/budget/${budgetItemId}`)
        .set('Cookie', cookieA)
        .set('X-XSRF-TOKEN', xsrf(cookieA))
        .send({ quantity: 4 })
      assert.equal(patchBudget.status, 200)
      assert.equal(patchBudget.body.data.manualTotalMinor, 1200000)
      assert.equal(patchBudget.body.data.combinedPlannedMinor, 1300000)
      assert.equal(patchBudget.body.data.isOverTarget, true)

      assert.equal(
        (await request(app).delete(`/api/v1/trips/${tripId}`).set('Cookie', cookieA).set('X-XSRF-TOKEN', xsrf(cookieA))).status,
        200
      )
      assert.equal(await TripBudgetItem.countDocuments({ trip: tripId }), 0)
    })

    await t.test('P5-03 & P5-04: Package slug, contact history, safety directory, RBAC admin, and audit logs', async () => {
      const pkgDetail = await request(app).get(`/api/v1/packages/${pkgSlug}`)
      assert.equal(pkgDetail.status, 200)
      assert.equal(pkgDetail.body.data.estimatedPriceMinor, 2850000)

      const pkgMissing = await request(app).get('/api/v1/packages/does-not-exist')
      assert.equal(pkgMissing.status, 404)

      const safetyRes = await request(app).get('/api/v1/safety/resources').query({ category: 'EMERGENCY_HELPLINE' })
      assert.equal(safetyRes.status, 200)
      assert.ok(safetyRes.body.data.some((r) => r.phone === '112'))
      assert.equal((await request(app).get('/api/v1/safety/resources').query({ category: 'FAKE' })).status, 400)

      const contactCreate = await request(app)
        .post('/api/v1/contact')
        .set('Cookie', cookieA)
        .set('X-XSRF-TOKEN', xsrf(cookieA))
        .send({
        name: 'Phase5 Alice',
        email: emailA,
        phone: phoneA,
        subject: 'Refund Policy Question',
        message: 'Checking cancellation window on draft request.',
      })
      assert.equal(contactCreate.status, 201)
      const contactId = contactCreate.body.contactMessage.id

      const myContacts = await request(app).get('/api/v1/contact/my').set('Cookie', cookieA)
      assert.equal(myContacts.status, 200)
      assert.equal(myContacts.body.data.length, 1)
      assert.equal(myContacts.body.data[0].status, 'NEW')

      // Non-admin blocked cleanly (403); unauth blocked (401)
      assert.equal((await request(app).get('/api/v1/admin/users')).status, 401)
      assert.equal(
        (await request(app)
          .patch(`/api/v1/admin/contact/${contactId}`)
          .set('Cookie', cookieA)
          .set('X-XSRF-TOKEN', xsrf(cookieA))
          .send({ status: 'RESOLVED' }))
          .status,
        403
      )

      const adminPatchContact = await request(app)
        .patch(`/api/v1/admin/contact/${contactId}`)
        .set('Cookie', cookieAdmin)
        .set('X-XSRF-TOKEN', xsrf(cookieAdmin))
        .send({ status: 'IN_REVIEW' })
      assert.equal(adminPatchContact.status, 200)
      assert.equal(adminPatchContact.body.data.status, 'IN_REVIEW')

      // Admin user status update revokes Bob's session & logs AuditLog (self-disable blocked 400)
      const selfDisable = await request(app)
        .patch(`/api/v1/admin/users/${adminUser._id}/status`)
        .set('Cookie', cookieAdmin)
        .set('X-XSRF-TOKEN', xsrf(cookieAdmin))
        .send({ isActive: false })
      assert.equal(selfDisable.status, 400)

      const disableBob = await request(app)
        .patch(`/api/v1/admin/users/${userB._id}/status`)
        .set('Cookie', cookieAdmin)
        .set('X-XSRF-TOKEN', xsrf(cookieAdmin))
        .send({ isActive: false })
      assert.equal(disableBob.status, 200)
      assert.equal(disableBob.body.data.isActive, false)

      const bobAfterDisable = await request(app).get('/api/v1/auth/me').set('Cookie', cookieB)
      assert.equal(bobAfterDisable.status, 401)

      const adminAudit = await request(app).get('/api/v1/admin/audit-logs').set('Cookie', cookieAdmin)
      assert.equal(adminAudit.status, 200)
      assert.ok(adminAudit.body.data.some((l) => l.action === 'CONTACT_STATUS_UPDATED'))
      assert.ok(adminAudit.body.data.some((l) => l.action === 'USER_STATUS_UPDATED'))
    })

    await t.test('P5-05: Provider capability registry defaults PLANNING_ONLY and manual starter builds honest trip', async () => {
      const providersRes = await request(app).get('/api/v1/providers')
      assert.equal(providersRes.status, 200)
      assert.equal(providersRes.body.defaultCapabilityMode, 'PLANNING_ONLY')
      assert.ok(providersRes.body.data.length >= 5)
      for (const p of providersRes.body.data) {
        assert.equal(p.capabilityMode, 'PLANNING_ONLY')
        assert.equal(p.availableForLiveBooking, false)
      }

      const starterRes = await request(app)
        .post('/api/v1/providers/manual-starter')
        .set('Cookie', cookieA)
        .set('X-XSRF-TOKEN', xsrf(cookieA))
        .send({
          originLabel: 'Jaipur',
          destinationSlug: destSlug,
          startDate: isoDaysFromNow(12),
          endDate: isoDaysFromNow(14),
          travelerCount: 2,
          targetBudgetMinor: 500000,
        })
      assert.equal(starterRes.status, 201)
      assert.equal(starterRes.body.capabilityMode, 'PLANNING_ONLY')
      const tripId = starterRes.body.data.id
      const day0Id = starterRes.body.data.days[0].id

      const dayItems = await request(app)
        .get(`/api/v1/trips/${tripId}/days/${day0Id}/items`)
        .set('Cookie', cookieA)
      assert.equal(dayItems.status, 200)
      assert.equal(dayItems.body.data.length, 1)
      assert.equal(dayItems.body.data[0].placeId, placeDoc._id.toString())

      const budget = await request(app).get(`/api/v1/trips/${tripId}/budget`).set('Cookie', cookieA)
      assert.equal(budget.status, 200)
      assert.equal(budget.body.data.itineraryEstimatedMinor, 35000)
      assert.ok(budget.body.data.items.length >= 1)
    })
  }
)
