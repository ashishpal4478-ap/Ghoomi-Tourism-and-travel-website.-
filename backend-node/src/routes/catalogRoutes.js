const express = require('express')
const { requireDatabase } = require('../middleware/dbReady')
const {
  listDestinations,
  getDestinationBySlug,
  listDestinationPlaces,
  listPlaces,
  getPlaceById,
} = require('../controllers/catalogController')

const router = express.Router()

router.get('/destinations', requireDatabase, listDestinations)
router.get('/destinations/:slug', requireDatabase, getDestinationBySlug)
router.get('/destinations/:id/places', requireDatabase, listDestinationPlaces)
router.get('/places', requireDatabase, listPlaces)
router.get('/places/:id', requireDatabase, getPlaceById)

module.exports = router
