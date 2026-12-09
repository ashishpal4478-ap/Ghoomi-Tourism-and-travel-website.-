const express = require('express')
const { requireDatabase } = require('../middleware/dbReady')
const {
  DEFAULT_SAFETY_RESOURCES,
  seedSafetyResourcesIfEmpty,
  listSafetyResources,
} = require('../controllers/safetyController')

const router = express.Router()

router.get('/resources', requireDatabase, listSafetyResources)

module.exports = {
  router,
  DEFAULT_SAFETY_RESOURCES,
  seedSafetyResourcesIfEmpty,
}
