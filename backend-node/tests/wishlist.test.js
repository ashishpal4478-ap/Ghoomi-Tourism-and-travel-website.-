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
const Destination = require('../src/models/Destination')
const { Place } = require('../src/models/Place')
const { WishlistItem, WISHLIST_ITEM_TYPES } = require('../src/models/WishlistItem')

const hasRealMongo =
  Boolean(env.mongodbUri) &&
  !env.mongodbUri.includes('YOUR_PASSWORD') &&
  !env.mongodbUri.includes('<db_password>')

function extractXsrf(cookies) {
  const pair = (cookies || []).find((c) => c.startsWith('XSRF-TOKEN='))
  return pair ? pair.split(';')[0].split('=')[1] : ''
}

test('WishlistItem schema defines wishlist_items collection, itemType enum, and required indexes', () => {
  assert.equal(WishlistItem.collection.name, 'wishlist_items')
  assert.deepEqual(WISHLIST_ITEM_TYPES, ['PACKAGE', 'DESTINATION', 'PLACE'])

  const indexes = WishlistItem.schema.indexes()
  const uniqueIdx = indexes.find(
    ([fields, opts]) =>
      fields.user === 1 &&
      fields.itemType === 1 &&
      fields.targetId === 1 &&
      opts &&
      opts.unique === true
  )
  const queryIdx = indexes.find(
    ([fields]) => fields.user === 1 && fields.createdAt === -1
  )

  assert.ok(uniqueIdx, 'Expected unique { user: 1, itemType: 1, targetId: 1 } index')
  assert.ok(queryIdx, 'Expected query { user: 1, createdAt: -1 } index')
})

test(
  'Wishlist APIs (/api/v1/wishlist): CRUD, validation, duplicate prevention, CSRF & owner isolation',
  { skip: !hasRealMongo },
  async (t) => {
    const dbStatus = await connectToDatabase()
    if (!dbStatus.connected) {
      throw new Error(`MongoDB connection required for wishlist tests: ${dbStatus.error}`)
    }

    const host = (mongoose.connection.host || '').toLowerCase()
    if (host === '127.0.0.1' || host === 'localhost' || host === '::1') {
      await WishlistItem.syncIndexes()
    }

    const app = createApp()
    const stamp = Date.now()
    const emailA = `wishlist.a.${stamp}@example.com`
    const emailB = `wishlist.b.${stamp}@example.com`
    const phoneA = `+9193${String(stamp).slice(-8)}`
    const phoneB = `+9194${String(stamp).slice(-8)}`
    const password = 'WishlistPass@123'

    let userA
    let userB
    let activePkg
    let inactivePkg
    let activeDest
    let inactiveDest
    let activePlace
    let inactivePlace

    t.after(async () => {
      const userIds = [userA?._id, userB?._id].filter(Boolean)
      const pkgIds = [activePkg?._id, inactivePkg?._id].filter(Boolean)
      const destIds = [activeDest?._id, inactiveDest?._id].filter(Boolean)
      const placeIds = [activePlace?._id, inactivePlace?._id].filter(Boolean)

      await Promise.all([
        userIds.length ? WishlistItem.deleteMany({ user: { $in: userIds } }) : Promise.resolve(),
        placeIds.length ? Place.deleteMany({ _id: { $in: placeIds } }) : Promise.resolve(),
        destIds.length ? Destination.deleteMany({ _id: { $in: destIds } }) : Promise.resolve(),
        pkgIds.length ? Package.deleteMany({ _id: { $in: pkgIds } }) : Promise.resolve(),
        userIds.length ? User.deleteMany({ _id: { $in: userIds } }) : Promise.resolve(),
      ])
      await mongoose.disconnect()
    })

    const passwordHash = await bcrypt.hash(password, 10)
    ;[userA, userB] = await User.create([
      {
        name: 'Wishlist Alice',
        email: emailA,
        phone: phoneA,
        passwordHash,
        accountType: 'traveller',
        role: 'USER',
        verificationStatus: 'VERIFIED',
        isActive: true,
      },
      {
        name: 'Wishlist Bob',
        email: emailB,
        phone: phoneB,
        passwordHash,
        accountType: 'traveller',
        role: 'USER',
        verificationStatus: 'VERIFIED',
        isActive: true,
      },
    ])

    ;[activePkg, inactivePkg] = await Package.create([
      {
        slug: `wl-pkg-active-${stamp}`,
        title: 'Wishlist Spiti Valley Package',
        category: 'tour',
        destination: 'Spiti',
        durationDays: 6,
        estimatedPriceInr: 18500,
        availabilityMode: 'PLANNING_ONLY',
        isActive: true,
      },
      {
        slug: `wl-pkg-inactive-${stamp}`,
        title: 'Archived Package',
        category: 'tour',
        destination: 'Spiti',
        durationDays: 3,
        estimatedPriceInr: 9000,
        availabilityMode: 'PLANNING_ONLY',
        isActive: false,
      },
    ])

    ;[activeDest, inactiveDest] = await Destination.create([
      {
        slug: `wl-dest-active-${stamp}`,
        name: 'Udaipur',
        stateRegion: 'Rajasthan',
        countryCode: 'IN',
        summary: 'City of Lakes',
        active: true,
      },
      {
        slug: `wl-dest-inactive-${stamp}`,
        name: 'Archived Dest',
        stateRegion: 'Nowhere',
        countryCode: 'IN',
        active: false,
      },
    ])

    ;[activePlace, inactivePlace] = await Place.create([
      {
        destination: activeDest._id,
        name: 'City Palace',
        category: 'ATTRACTION',
        addressLabel: 'Old City, Udaipur',
        estimatedCostMinor: 40000,
        currency: 'INR',
        active: true,
      },
      {
        destination: activeDest._id,
        name: 'Closed Museum',
        category: 'ATTRACTION',
        estimatedCostMinor: 10000,
        currency: 'INR',
        active: false,
      },
    ])

    const loginA = await request(app).post('/api/v1/auth/login').send({ email: emailA, password })
    const loginB = await request(app).post('/api/v1/auth/login').send({ email: emailB, password })
    assert.equal(loginA.status, 200)
    assert.equal(loginB.status, 200)
    const cookieA = loginA.headers['set-cookie']
    const cookieB = loginB.headers['set-cookie']

    await t.test('rejects unauthenticated requests with 401 and missing CSRF token with 403', async () => {
      const getUnauth = await request(app).get('/api/v1/wishlist')
      assert.equal(getUnauth.status, 401)

      const postUnauth = await request(app).post('/api/v1/wishlist').send({
        itemType: 'PACKAGE',
        targetId: activePkg._id.toString(),
      })
      assert.equal(postUnauth.status, 401)

      const delUnauth = await request(app).delete(
        `/api/v1/wishlist/PACKAGE/${activePkg._id.toString()}`
      )
      assert.equal(delUnauth.status, 401)

      const postNoCsrf = await request(app)
        .post('/api/v1/wishlist')
        .set('Cookie', cookieA)
        .send({ itemType: 'PACKAGE', targetId: activePkg._id.toString() })
      assert.equal(postNoCsrf.status, 403)

      const delNoCsrf = await request(app)
        .delete(`/api/v1/wishlist/PACKAGE/${activePkg._id.toString()}`)
        .set('Cookie', cookieA)
      assert.equal(delNoCsrf.status, 403)
    })

    await t.test('rejects invalid itemType, invalid ObjectId, non-existent targets, and inactive targets', async () => {
      const badTypePost = await request(app)
        .post('/api/v1/wishlist')
        .set('Cookie', cookieA)
        .set('X-XSRF-TOKEN', extractXsrf(cookieA))
        .send({ itemType: 'HOTEL', targetId: activePkg._id.toString() })
      assert.equal(badTypePost.status, 400)

      const badTypeGet = await request(app).get('/api/v1/wishlist?itemType=HOTEL').set('Cookie', cookieA)
      assert.equal(badTypeGet.status, 400)

      const badTypeDel = await request(app)
        .delete(`/api/v1/wishlist/HOTEL/${activePkg._id.toString()}`)
        .set('Cookie', cookieA)
        .set('X-XSRF-TOKEN', extractXsrf(cookieA))
      assert.equal(badTypeDel.status, 400)

      const badIdPost = await request(app)
        .post('/api/v1/wishlist')
        .set('Cookie', cookieA)
        .set('X-XSRF-TOKEN', extractXsrf(cookieA))
        .send({ itemType: 'PACKAGE', targetId: 'not-an-objectid' })
      assert.equal(badIdPost.status, 400)

      const twelveCharBogusId = await request(app)
        .post('/api/v1/wishlist')
        .set('Cookie', cookieA)
        .set('X-XSRF-TOKEN', extractXsrf(cookieA))
        .send({ itemType: 'PACKAGE', targetId: 'abcdefghijkl' })
      assert.equal(twelveCharBogusId.status, 400)

      const badIdDel = await request(app)
        .delete('/api/v1/wishlist/DESTINATION/bad-id')
        .set('Cookie', cookieA)
        .set('X-XSRF-TOKEN', extractXsrf(cookieA))
      assert.equal(badIdDel.status, 400)

      const missingTarget = await request(app)
        .post('/api/v1/wishlist')
        .set('Cookie', cookieA)
        .set('X-XSRF-TOKEN', extractXsrf(cookieA))
        .send({ itemType: 'PACKAGE', targetId: new mongoose.Types.ObjectId().toString() })
      assert.equal(missingTarget.status, 404)

      for (const [itemType, inactiveDoc] of [
        ['PACKAGE', inactivePkg],
        ['DESTINATION', inactiveDest],
        ['PLACE', inactivePlace],
      ]) {
        const res = await request(app)
          .post('/api/v1/wishlist')
          .set('Cookie', cookieA)
          .set('X-XSRF-TOKEN', extractXsrf(cookieA))
          .send({ itemType, targetId: inactiveDoc._id.toString() })
        assert.equal(res.status, 404, `Expected inactive ${itemType} to be rejected`)
      }
    })

    await t.test('adds PACKAGE, DESTINATION, and PLACE items and fetches hydrated wishlist', async () => {
      const addPkg = await request(app)
        .post('/api/v1/wishlist')
        .set('Cookie', cookieA)
        .set('X-XSRF-TOKEN', extractXsrf(cookieA))
        .send({ itemType: 'PACKAGE', targetId: activePkg._id.toString() })
      assert.equal(addPkg.status, 201)
      assert.equal(addPkg.body.success, true)
      assert.equal(addPkg.body.created, true)
      assert.equal(addPkg.body.alreadySaved, false)
      assert.equal(addPkg.body.item.itemType, 'PACKAGE')
      assert.equal(addPkg.body.item.target.title, 'Wishlist Spiti Valley Package')

      const addDest = await request(app)
        .post('/api/v1/wishlist')
        .set('Cookie', cookieA)
        .set('X-XSRF-TOKEN', extractXsrf(cookieA))
        .send({ itemType: 'destination', targetId: activeDest._id.toString() })
      assert.equal(addDest.status, 201)
      assert.equal(addDest.body.item.itemType, 'DESTINATION')
      assert.equal(addDest.body.item.target.name, 'Udaipur')

      const addPlace = await request(app)
        .post('/api/v1/wishlist')
        .set('Cookie', cookieA)
        .set('X-XSRF-TOKEN', extractXsrf(cookieA))
        .send({ itemType: 'PLACE', targetId: activePlace._id.toString() })
      assert.equal(addPlace.status, 201)
      assert.equal(addPlace.body.item.itemType, 'PLACE')
      assert.equal(addPlace.body.item.target.name, 'City Palace')

      const fetchAll = await request(app).get('/api/v1/wishlist').set('Cookie', cookieA)
      assert.equal(fetchAll.status, 200)
      assert.equal(fetchAll.body.success, true)
      assert.equal(fetchAll.body.count, 3)
      assert.equal(fetchAll.body.items.length, 3)
      assert.equal(fetchAll.body.items[0].itemType, 'PLACE')
      assert.equal(fetchAll.body.items[2].itemType, 'PACKAGE')

      const fetchPackagesOnly = await request(app)
        .get('/api/v1/wishlist?itemType=PACKAGE')
        .set('Cookie', cookieA)
      assert.equal(fetchPackagesOnly.status, 200)
      assert.equal(fetchPackagesOnly.body.items.length, 1)
      assert.equal(fetchPackagesOnly.body.items[0].targetId, activePkg._id.toString())
    })

    await t.test('prevents duplicate wishlist entries sequentially and under concurrent requests', async () => {
      const dupSeq = await request(app)
        .post('/api/v1/wishlist')
        .set('Cookie', cookieA)
        .set('X-XSRF-TOKEN', extractXsrf(cookieA))
        .send({ itemType: 'PACKAGE', targetId: activePkg._id.toString() })
      assert.equal(dupSeq.status, 200)
      assert.equal(dupSeq.body.created, false)
      assert.equal(dupSeq.body.alreadySaved, true)

      const countSeq = await WishlistItem.countDocuments({
        user: userA._id,
        itemType: 'PACKAGE',
        targetId: activePkg._id,
      })
      assert.equal(countSeq, 1)

      // Concurrent duplicate add for User B on activeDest -> strictly 1 DB entry ([201, 200])
      const [c1, c2] = await Promise.all([
        request(app)
          .post('/api/v1/wishlist')
          .set('Cookie', cookieB)
          .set('X-XSRF-TOKEN', extractXsrf(cookieB))
          .send({ itemType: 'DESTINATION', targetId: activeDest._id.toString() }),
        request(app)
          .post('/api/v1/wishlist')
          .set('Cookie', cookieB)
          .set('X-XSRF-TOKEN', extractXsrf(cookieB))
          .send({ itemType: 'DESTINATION', targetId: activeDest._id.toString() }),
      ])
      const statuses = [c1.status, c2.status].sort()
      assert.deepEqual(statuses, [200, 201])

      const countConc = await WishlistItem.countDocuments({
        user: userB._id,
        itemType: 'DESTINATION',
        targetId: activeDest._id,
      })
      assert.equal(countConc, 1)
    })

    await t.test('enforces strict cross-user wishlist isolation and removes items cleanly', async () => {
      const fetchB = await request(app).get('/api/v1/wishlist').set('Cookie', cookieB)
      assert.equal(fetchB.status, 200)
      assert.equal(fetchB.body.items.length, 1)
      assert.equal(fetchB.body.items[0].targetId, activeDest._id.toString())

      // User B cannot delete User A's PACKAGE or PLACE item
      const crossDel = await request(app)
        .delete(`/api/v1/wishlist/PACKAGE/${activePkg._id.toString()}`)
        .set('Cookie', cookieB)
        .set('X-XSRF-TOKEN', extractXsrf(cookieB))
      assert.equal(crossDel.status, 404)

      // Verify User A's item still exists
      const stillInA = await WishlistItem.findOne({
        user: userA._id,
        itemType: 'PACKAGE',
        targetId: activePkg._id,
      })
      assert.ok(stillInA)

      // User A removes PACKAGE item
      const delOk = await request(app)
        .delete(`/api/v1/wishlist/PACKAGE/${activePkg._id.toString()}`)
        .set('Cookie', cookieA)
        .set('X-XSRF-TOKEN', extractXsrf(cookieA))
      assert.equal(delOk.status, 200)
      assert.equal(delOk.body.success, true)
      assert.equal(delOk.body.deleted.itemType, 'PACKAGE')
      assert.equal(delOk.body.deleted.targetId, activePkg._id.toString())

      // Second delete returns 404
      const delAgain = await request(app)
        .delete(`/api/v1/wishlist/PACKAGE/${activePkg._id.toString()}`)
        .set('Cookie', cookieA)
        .set('X-XSRF-TOKEN', extractXsrf(cookieA))
      assert.equal(delAgain.status, 404)

      // Fetch User A wishlist confirms only 2 remain
      const fetchAAfter = await request(app).get('/api/v1/wishlist').set('Cookie', cookieA)
      assert.equal(fetchAAfter.status, 200)
      assert.equal(fetchAAfter.body.items.length, 2)
      assert.equal(
        fetchAAfter.body.items.some((item) => item.targetId === activePkg._id.toString()),
        false
      )
    })
  }
)
