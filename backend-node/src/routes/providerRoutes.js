const express = require('express')
const { requireDatabase } = require('../middleware/dbReady')
const { requireAuth } = require('../middleware/auth')
const { validateBody } = require('../middleware/validate')
const { manualStarterSchema } = require('../validators')
const {
  DEFAULT_PROVIDERS,
  seedProvidersIfEmpty,
  listProviders,
  createManualStarterTrip,
} = require('../controllers/providerController')

const router = express.Router()

router.get('/', requireDatabase, listProviders)
router.post('/manual-starter', requireDatabase, requireAuth, validateBody(manualStarterSchema), createManualStarterTrip)

module.exports = {
  router,
  DEFAULT_PROVIDERS,
  seedProvidersIfEmpty,
}
