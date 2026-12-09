const { connectToDatabase } = require('../config/db')
const Destination = require('../models/Destination')
const { Place } = require('../models/Place')

const DEFAULT_CATALOG = [
  {
    destination: {
      slug: 'jaipur-rajasthan',
      name: 'Jaipur',
      stateRegion: 'Rajasthan',
      countryCode: 'IN',
      latitude: 26.9124,
      longitude: 75.7873,
      summary: 'Historic Pink City known for forts, bazaars, and Rajasthani hospitality.',
      contentSource: 'Ghoomi Curated Destination Guide',
      imageLicenseRef: 'editorial-placeholder-jaipur',
      active: true,
    },
    places: [
      {
        name: 'Hawa Mahal',
        category: 'ATTRACTION',
        addressLabel: 'Badi Choupad, Jaipur',
        latitude: 26.9239,
        longitude: 75.8267,
        description: 'Iconic honeycomb-windowed sandstone facade in old Jaipur.',
        sourceName: 'Ghoomi Curated Catalog',
        estimatedCostMinor: 20000,
        currency: 'INR',
      },
      {
        name: 'Laxmi Misthan Bhandar',
        category: 'RESTAURANT',
        addressLabel: 'Johari Bazaar, Jaipur',
        latitude: 26.9196,
        longitude: 75.8269,
        description: 'Traditional Rajasthani thali and heritage sweets spot.',
        sourceName: 'Ghoomi Curated Catalog',
        estimatedCostMinor: 60000,
        currency: 'INR',
      },
      {
        name: 'Amber Fort Evening Heritage Walk',
        category: 'ACTIVITY',
        addressLabel: 'Devisinghpura, Amer, Jaipur',
        latitude: 26.9855,
        longitude: 75.8513,
        description: 'Guided heritage walking circuit around Amber hilltop courts.',
        sourceName: 'Ghoomi Curated Catalog',
        estimatedCostMinor: 50000,
        currency: 'INR',
      },
    ],
  },
  {
    destination: {
      slug: 'goa-coastal',
      name: 'Goa',
      stateRegion: 'Goa',
      countryCode: 'IN',
      latitude: 15.2993,
      longitude: 74.124,
      summary: 'Coastal beaches, Portuguese heritage quarters, and konkan cuisine.',
      contentSource: 'Ghoomi Curated Destination Guide',
      imageLicenseRef: 'editorial-placeholder-goa',
      active: true,
    },
    places: [
      {
        name: 'Fontainhas Latin Quarter',
        category: 'ATTRACTION',
        addressLabel: 'Panaji, Goa',
        latitude: 15.4989,
        longitude: 73.8318,
        description: 'Colorful heritage lanes with colonial villas and cafes.',
        sourceName: 'Ghoomi Curated Catalog',
        estimatedCostMinor: 0,
        currency: 'INR',
      },
      {
        name: 'Grand Island Kayaking & Snorkel Intro',
        category: 'ACTIVITY',
        addressLabel: 'Vasco / South Goa Coast',
        latitude: 15.3515,
        longitude: 73.7764,
        description: 'Indicative planning estimate for supervised coastal bay activity.',
        sourceName: 'Ghoomi Curated Catalog',
        estimatedCostMinor: 250000,
        currency: 'INR',
      },
      {
        name: 'Panjim Spice Courtyard',
        category: 'RESTAURANT',
        addressLabel: 'MG Road, Panaji',
        latitude: 15.496,
        longitude: 73.825,
        description: 'Family-friendly Goan fish curry and coastal thali dining.',
        sourceName: 'Ghoomi Curated Catalog',
        estimatedCostMinor: 75000,
        currency: 'INR',
      },
    ],
  },
  {
    destination: {
      slug: 'srinagar-kashmir',
      name: 'Srinagar',
      stateRegion: 'Jammu & Kashmir',
      countryCode: 'IN',
      latitude: 34.0837,
      longitude: 74.7973,
      summary: 'Dal Lake shikara circuits, Mughal gardens, and Himalayan day excursions.',
      contentSource: 'Ghoomi Curated Destination Guide',
      imageLicenseRef: 'editorial-placeholder-srinagar',
      active: true,
    },
    places: [
      {
        name: 'Mughal Gardens Nishat Bagh',
        category: 'ATTRACTION',
        addressLabel: 'Boulevard Road, Srinagar',
        latitude: 34.1255,
        longitude: 74.8808,
        description: 'Terraced lakeside garden facing the Zabarwan range.',
        sourceName: 'Ghoomi Curated Catalog',
        estimatedCostMinor: 10000,
        currency: 'INR',
      },
      {
        name: 'Dal Lake Tourist Facilitation Point',
        category: 'OTHER',
        addressLabel: 'Ghat No. 12, Dal Lake',
        latitude: 34.093,
        longitude: 74.843,
        description: 'Official tourist assistance counter & ghat embarkation point.',
        sourceName: 'Ghoomi Curated Catalog',
        estimatedCostMinor: 0,
        currency: 'INR',
      },
    ],
  },
]

async function seedDestinationsIfEmpty() {
  let destinationsUpserted = 0
  let placesUpserted = 0

  for (const entry of DEFAULT_CATALOG) {
    const destRes = await Destination.updateOne(
      { slug: entry.destination.slug },
      { $setOnInsert: entry.destination },
      { upsert: true }
    )
    if (destRes.upsertedCount > 0) destinationsUpserted += 1

    const destDoc = await Destination.findOne({ slug: entry.destination.slug }).select('_id').lean()
    if (!destDoc) continue

    for (const place of entry.places) {
      const placeRes = await Place.updateOne(
        { destination: destDoc._id, name: place.name },
        {
          $setOnInsert: {
            ...place,
            destination: destDoc._id,
            active: true,
          },
        },
        { upsert: true }
      )
      if (placeRes.upsertedCount > 0) placesUpserted += 1
    }
  }

  return { destinationsUpserted, placesUpserted }
}

if (require.main === module) {
  connectToDatabase()
    .then(async (status) => {
      if (!status.connected) {
        console.error('[Seed] Cannot seed destinations without MongoDB connection.')
        process.exit(1)
      }
      const res = await seedDestinationsIfEmpty()
      console.log('[Seed] Catalog upserted:', res)
      process.exit(0)
    })
    .catch((err) => {
      console.error('[Seed] Error:', err.message)
      process.exit(1)
    })
}

module.exports = { DEFAULT_CATALOG, seedDestinationsIfEmpty }
