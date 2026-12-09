const { connectToDatabase } = require('../config/db')
const Package = require('../models/Package')

const DEFAULT_PACKAGES = [
  {
    slug: 'kashmir-alpine-escape-5d',
    title: 'Kashmir Alpine Escape (Planning Estimate)',
    category: 'holiday',
    destination: 'Srinagar & Gulmarg, Jammu & Kashmir',
    durationDays: 5,
    estimatedPriceInr: 28500,
    estimatedPriceMinor: 2850000,
    availabilityMode: 'PLANNING_ONLY',
    summary: 'Curated 5-day mountain itinerary template with houseboat stay and gondola planning guide.',
    highlights: ['Dal Lake Houseboat', 'Gulmarg Valley', 'Pahalgam Scenic Route'],
  },
  {
    slug: 'goa-coastal-retreat-4d',
    title: 'Goa Coastal Retreat (Planning Estimate)',
    category: 'holiday',
    destination: 'North & South Goa',
    durationDays: 4,
    estimatedPriceInr: 19500,
    estimatedPriceMinor: 1950000,
    availabilityMode: 'PLANNING_ONLY',
    summary: 'Relaxed coastal itinerary combining heritage walks, beach stays, and local Goan cuisine.',
    highlights: ['Fontainhas Walk', 'South Goa Beaches', 'Sunset Cruise'],
  },
  {
    slug: 'jaipur-heritage-stay-3d',
    title: 'Jaipur Royal Heritage Tour (Planning Estimate)',
    category: 'tour',
    destination: 'Jaipur, Rajasthan',
    durationDays: 3,
    estimatedPriceInr: 15000,
    estimatedPriceMinor: 1500000,
    availabilityMode: 'PLANNING_ONLY',
    summary: '3-day heritage circuit covering Amber Fort, City Palace, and traditional Rajasthani dining.',
    highlights: ['Amber Fort', 'Hawa Mahal', 'Bapu Bazaar'],
  },
]

async function seedPackagesIfEmpty() {
  const ops = DEFAULT_PACKAGES.map((pkg) => ({
    updateOne: {
      filter: { slug: pkg.slug },
      update: { $setOnInsert: pkg },
      upsert: true,
    },
  }))
  const result = await Package.bulkWrite(ops)
  return result
}

if (require.main === module) {
  connectToDatabase()
    .then(async (status) => {
      if (!status.connected) {
        console.error('[Seed] Cannot seed packages without MongoDB connection.')
        process.exit(1)
      }
      const res = await seedPackagesIfEmpty()
      console.log('[Seed] Packages upserted (insert-only):', res.upsertedCount)
      process.exit(0)
    })
    .catch((err) => {
      console.error('[Seed] Error:', err.message)
      process.exit(1)
    })
}

module.exports = { DEFAULT_PACKAGES, seedPackagesIfEmpty }
