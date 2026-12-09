const express = require('express')
const { SafetyResource, SAFETY_CATEGORIES } = require('../models/SafetyResource')
const { requireDatabase } = require('../middleware/dbReady')

const router = express.Router()

const DEFAULT_SAFETY_RESOURCES = [
  {
    slug: 'india-national-emergency-112',
    title: 'National Emergency Helpline (ERSS)',
    category: 'EMERGENCY_HELPLINE',
    region: 'India National',
    phone: '112',
    url: 'https://112.gov.in/',
    summary: 'Unified 24x7 emergency helpline across India for police, fire, and rescue assistance.',
    sourceName: 'Government of India ERSS',
    priority: 1,
    isActive: true,
  },
  {
    slug: 'india-ambulance-medical-108',
    title: 'Emergency Medical & Ambulance Service',
    category: 'MEDICAL',
    region: 'India National',
    phone: '108',
    url: '',
    summary: '24x7 toll-free emergency ambulance dispatch across participating Indian states.',
    sourceName: 'National Health Mission Directory',
    priority: 2,
    isActive: true,
  },
  {
    slug: 'india-tourist-helpline-1363',
    title: 'Ministry of Tourism 24x7 Helpline',
    category: 'GENERAL',
    region: 'India National',
    phone: '1800-11-1363',
    url: 'https://tourism.gov.in/',
    summary: 'Multilingual domestic and international tourist assistance helpline.',
    sourceName: 'Ministry of Tourism, Government of India',
    priority: 3,
    isActive: true,
  },
  {
    slug: 'india-highway-road-helpline-1033',
    title: 'National Highway Road Assistance Helpline',
    category: 'TRANSPORT_SAFETY',
    region: 'India National',
    phone: '1033',
    url: '',
    summary: '24x7 highway emergency ambulance, crane, and patrol support on NHAI corridors.',
    sourceName: 'NHAI Highway Operations',
    priority: 4,
    isActive: true,
  },
]

async function seedSafetyResourcesIfEmpty() {
  const existingCount = await SafetyResource.countDocuments({})
  if (existingCount > 0) return { upsertedCount: 0 }

  const ops = DEFAULT_SAFETY_RESOURCES.map((item) => ({
    updateOne: {
      filter: { slug: item.slug },
      update: { $setOnInsert: item },
      upsert: true,
    },
  }))
  const res = await SafetyResource.bulkWrite(ops)
  return { upsertedCount: res.upsertedCount || 0 }
}

router.get('/resources', requireDatabase, async (req, res, next) => {
  try {
    await seedSafetyResourcesIfEmpty()

    const filter = { isActive: true }
    if (typeof req.query.category === 'string' && req.query.category.trim()) {
      const cat = req.query.category.trim().toUpperCase()
      if (!SAFETY_CATEGORIES.includes(cat)) {
        return res.status(400).json({
          success: false,
          message: `Invalid safety category. Must be one of: ${SAFETY_CATEGORIES.join(', ')}.`,
        })
      }
      filter.category = cat
    }

    if (typeof req.query.region === 'string' && req.query.region.trim()) {
      const escaped = req.query.region.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      filter.region = new RegExp(escaped, 'i')
    }

    const rows = await SafetyResource.find(filter).sort({ priority: 1, title: 1 }).lean()
    const resources = rows.map((r) => ({
      id: r._id.toString(),
      slug: r.slug,
      title: r.title,
      category: r.category,
      region: r.region,
      phone: r.phone || '',
      url: r.url || '',
      summary: r.summary || '',
      sourceName: r.sourceName || '',
      verifiedAt: r.verifiedAt || null,
    }))

    return res.status(200).json({
      success: true,
      notice: 'Informational emergency directory only. Contact local emergency services directly during active emergencies.',
      data: resources,
      resources,
    })
  } catch (err) {
    return next(err)
  }
})

module.exports = {
  router,
  DEFAULT_SAFETY_RESOURCES,
  seedSafetyResourcesIfEmpty,
}
