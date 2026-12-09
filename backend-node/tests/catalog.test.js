const test = require('node:test')
const assert = require('node:assert/strict')
const request = require('supertest')
const mongoose = require('mongoose')

process.env.NODE_ENV = 'test'

const env = require('../src/config/env')
const { connectToDatabase } = require('../src/config/db')
const { createApp } = require('../src/app')
const Destination = require('../src/models/Destination')
const { Place } = require('../src/models/Place')
const { DEFAULT_CATALOG, seedDestinationsIfEmpty } = require('../src/scripts/seedDestinations')

const hasRealMongo =
  Boolean(env.mongodbUri) &&
  !env.mongodbUri.includes('YOUR_PASSWORD') &&
  !env.mongodbUri.includes('<db_password>')

test('Place validates integer minor paise estimatedCostMinor cleanly', () => {
  const validPlace = new Place({
    destination: new mongoose.Types.ObjectId(),
    name: 'Valid Place',
    category: 'ATTRACTION',
    estimatedCostMinor: 25000,
  })
  assert.equal(validPlace.validateSync(), undefined)

  const floatCostPlace = new Place({
    destination: new mongoose.Types.ObjectId(),
    name: 'Float Place',
    category: 'ATTRACTION',
    estimatedCostMinor: 250.5,
  })
  assert.ok(floatCostPlace.validateSync()?.errors?.estimatedCostMinor)
})

test(
  'Phase 3 Catalog APIs (7 ported DestinationControllerTest suites + pagination, sort, seeding, validation)',
  { skip: !hasRealMongo },
  async (t) => {
    const dbStatus = await connectToDatabase()
    if (!dbStatus.connected) {
      throw new Error(`MongoDB connection required for catalog tests: ${dbStatus.error}`)
    }

    const app = createApp()
    const runId = Date.now()
    const TEST_SLUG = `test-destination-jaipur-${runId}`
    let testDestinationId
    let testAttractionId
    let testRestaurantId
    let testActivityId
    const seededSlugs = DEFAULT_CATALOG.map((c) => c.destination.slug)
    let preexistingSlugs = []

    t.before(async () => {
      const existing = await Destination.find({ slug: { $in: seededSlugs } }).select('slug').lean()
      preexistingSlugs = existing.map((d) => d.slug)

      const dest = await Destination.create({
        slug: TEST_SLUG,
        name: `Test Destination Jaipur ${runId}`,
        stateRegion: 'Rajasthan',
        countryCode: 'IN',
        latitude: 26.9124,
        longitude: 75.7873,
        summary: 'Historic pink city of royal palaces and rich heritage.',
        contentSource: 'Ported test fixture',
        active: true,
      })
      testDestinationId = dest._id.toString()

      const attraction = await Place.create({
        destination: dest._id,
        name: 'Hawa Mahal',
        category: 'ATTRACTION',
        description: 'Palace of Winds with honeycomb windows',
        sourceName: 'Test Directory',
        estimatedCostMinor: 20000,
        currency: 'INR',
        active: true,
      })
      testAttractionId = attraction._id.toString()

      const restaurant = await Place.create({
        destination: dest._id,
        name: 'Laxmi Misthan Bhandar',
        category: 'RESTAURANT',
        description: 'Famous Rajasthani thali and traditional sweets',
        sourceName: 'Test Directory',
        estimatedCostMinor: 60000,
        currency: 'INR',
        active: true,
      })
      testRestaurantId = restaurant._id.toString()

      const activity = await Place.create({
        destination: dest._id,
        name: 'Jhalana Safari Track',
        category: 'ACTIVITY',
        description: 'Guided conservation jeep safari estimate',
        sourceName: 'Test Directory',
        estimatedCostMinor: 150000,
        currency: 'INR',
        active: true,
      })
      testActivityId = activity._id.toString()
    })

    t.after(async () => {
      if (testDestinationId) {
        await Place.deleteMany({ destination: testDestinationId })
        await Destination.deleteOne({ _id: testDestinationId })
      }
      const createdSeedSlugs = seededSlugs.filter((s) => !preexistingSlugs.includes(s))
      if (createdSeedSlugs.length > 0) {
        const dests = await Destination.find({ slug: { $in: createdSeedSlugs } }).select('_id').lean()
        const destIds = dests.map((d) => d._id)
        if (destIds.length > 0) {
          await Place.deleteMany({ destination: { $in: destIds } })
        }
        await Destination.deleteMany({ slug: { $in: createdSeedSlugs } })
      }
      await mongoose.disconnect()
    })

    await t.test('1. getDestinations is public and returns active list with pagination', async () => {
      const res = await request(app).get('/api/v1/destinations').query({ page: 1, limit: 20 })
      assert.equal(res.status, 200)
      assert.equal(res.body.success, true)
      assert.ok(Array.isArray(res.body.data))
      assert.ok(res.body.data.length >= 1)
      assert.equal(res.body.pagination.page, 1)
      assert.equal(res.body.pagination.limit, 20)
    })

    await t.test('2. getDestinations with query filter returns matching destination', async () => {
      const res = await request(app)
        .get('/api/v1/destinations')
        .query({ query: `Jaipur ${runId}` })
      assert.equal(res.status, 200)
      assert.equal(res.body.success, true)
      assert.equal(res.body.data.length, 1)
      assert.equal(res.body.data[0].slug, TEST_SLUG)
      assert.equal(res.body.data[0].name, `Test Destination Jaipur ${runId}`)
    })

    await t.test('3. getDestinationBySlug succeeds', async () => {
      const res = await request(app).get(`/api/v1/destinations/${TEST_SLUG}`)
      assert.equal(res.status, 200)
      assert.equal(res.body.success, true)
      assert.equal(res.body.data.id, testDestinationId)
      assert.equal(res.body.data.name, `Test Destination Jaipur ${runId}`)
      assert.equal(res.body.data.stateRegion, 'Rajasthan')
    })

    await t.test('4. getDestinationBySlug not found returns 404', async () => {
      const res = await request(app).get('/api/v1/destinations/non-existent-slug-xyz')
      assert.equal(res.status, 404)
      assert.equal(res.body.success, false)
    })

    await t.test('5. getPlacesByDestination returns places and handles invalid/missing destination IDs', async () => {
      const res = await request(app).get(`/api/v1/destinations/${testDestinationId}/places`)
      assert.equal(res.status, 200)
      assert.equal(res.body.success, true)
      assert.ok(res.body.data.length >= 3)

      const badIdRes = await request(app).get('/api/v1/destinations/bad-object-id/places')
      assert.equal(badIdRes.status, 400)

      const missingRes = await request(app).get(`/api/v1/destinations/${new mongoose.Types.ObjectId()}/places`)
      assert.equal(missingRes.status, 404)
    })

    await t.test('6. getPlaces filters by category (RESTAURANT, ATTRACTION, ACTIVITY) and validates enums/sorting', async () => {
      const restRes = await request(app)
        .get('/api/v1/places')
        .query({ destinationId: testDestinationId, category: 'RESTAURANT' })
      assert.equal(restRes.status, 200)
      assert.equal(restRes.body.data[0].name, 'Laxmi Misthan Bhandar')
      assert.equal(restRes.body.data[0].category, 'RESTAURANT')
      assert.equal(restRes.body.data[0].id, testRestaurantId)

      const attrRes = await request(app)
        .get('/api/v1/places')
        .query({ destinationId: testDestinationId, category: 'ATTRACTION' })
      assert.equal(attrRes.status, 200)
      assert.equal(attrRes.body.data[0].name, 'Hawa Mahal')
      assert.equal(attrRes.body.data[0].category, 'ATTRACTION')

      const actRes = await request(app)
        .get('/api/v1/places')
        .query({ destinationId: testDestinationId, category: 'ACTIVITY', query: 'Safari' })
      assert.equal(actRes.status, 200)
      assert.equal(actRes.body.data[0].id, testActivityId)

      const sortedDesc = await request(app)
        .get('/api/v1/places')
        .query({ destinationId: testDestinationId, sort: 'cost_desc' })
      assert.equal(sortedDesc.status, 200)
      assert.equal(sortedDesc.body.data[0].estimatedCostMinor, 150000)

      const invalidCat = await request(app).get('/api/v1/places').query({ category: 'UNKNOWN_TYPE' })
      assert.equal(invalidCat.status, 400)
    })

    await t.test('7. getPlaceById succeeds and rejects invalid/missing IDs safely', async () => {
      const res = await request(app).get(`/api/v1/places/${testAttractionId}`)
      assert.equal(res.status, 200)
      assert.equal(res.body.success, true)
      assert.equal(res.body.data.id, testAttractionId)
      assert.equal(res.body.data.name, 'Hawa Mahal')
      assert.equal(res.body.data.estimatedCostMinor, 20000)

      const invalidIdRes = await request(app).get('/api/v1/places/not-valid-id')
      assert.equal(invalidIdRes.status, 400)

      const missingRes = await request(app).get(`/api/v1/places/${new mongoose.Types.ObjectId()}`)
      assert.equal(missingRes.status, 404)
    })

    await t.test('8. seedDestinationsIfEmpty is idempotent and creates zero duplicates on re-run', async () => {
      await seedDestinationsIfEmpty()
      const countAfterFirst = await Destination.countDocuments({ slug: { $in: seededSlugs } })
      const placesBefore = await Place.countDocuments({})

      const second = await seedDestinationsIfEmpty()
      const countAfterSecond = await Destination.countDocuments({ slug: { $in: seededSlugs } })
      const placesAfter = await Place.countDocuments({})

      assert.equal(countAfterFirst, seededSlugs.length)
      assert.equal(countAfterSecond, seededSlugs.length)
      assert.equal(second.destinationsUpserted, 0)
      assert.equal(second.placesUpserted, 0)
      assert.equal(placesAfter, placesBefore)
    })
  }
)
