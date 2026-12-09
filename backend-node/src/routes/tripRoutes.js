const express = require('express')

const { requireDatabase } = require('../middleware/dbReady')
const { requireAuth } = require('../middleware/auth')
const { validateBody } = require('../middleware/validate')
const {
  createTripSchema,
  updateTripSchema,
  tripPreferencesSchema,
  createItineraryItemSchema,
  updateItineraryItemSchema,
  createBudgetItemSchema,
  updateBudgetItemSchema,
} = require('../validators')
const {
  createTrip,
  listTrips,
  getTripById,
  updateTrip,
  getTripPreferences,
  updateTripPreferences,
  deleteTrip,
  addItineraryItem,
  listItineraryItems,
  updateItineraryItem,
  deleteItineraryItem,
  getTripBudget,
  createTripBudgetItem,
  updateTripBudgetItem,
  deleteTripBudgetItem,
} = require('../controllers/tripController')

const router = express.Router()

router.post('/', requireDatabase, requireAuth, validateBody(createTripSchema), createTrip)
router.get('/', requireDatabase, requireAuth, listTrips)
router.get('/:id', requireDatabase, requireAuth, getTripById)
router.patch('/:id', requireDatabase, requireAuth, validateBody(updateTripSchema), updateTrip)
router.put('/:id', requireDatabase, requireAuth, validateBody(updateTripSchema), updateTrip)
router.get('/:id/preferences', requireDatabase, requireAuth, getTripPreferences)
router.put('/:id/preferences', requireDatabase, requireAuth, validateBody(tripPreferencesSchema), updateTripPreferences)
router.delete('/:id', requireDatabase, requireAuth, deleteTrip)

router.post('/:tripId/days/:dayId/items', requireDatabase, requireAuth, validateBody(createItineraryItemSchema), addItineraryItem)
router.get('/:tripId/days/:dayId/items', requireDatabase, requireAuth, listItineraryItems)
router.patch('/:tripId/days/:dayId/items/:itemId', requireDatabase, requireAuth, validateBody(updateItineraryItemSchema), updateItineraryItem)
router.delete('/:tripId/days/:dayId/items/:itemId', requireDatabase, requireAuth, deleteItineraryItem)

router.get('/:id/budget', requireDatabase, requireAuth, getTripBudget)
router.post('/:id/budget', requireDatabase, requireAuth, validateBody(createBudgetItemSchema), createTripBudgetItem)
router.patch('/:id/budget/:budgetItemId', requireDatabase, requireAuth, validateBody(updateBudgetItemSchema), updateTripBudgetItem)
router.put('/:id/budget/:budgetItemId', requireDatabase, requireAuth, validateBody(updateBudgetItemSchema), updateTripBudgetItem)
router.delete('/:id/budget/:budgetItemId', requireDatabase, requireAuth, deleteTripBudgetItem)

module.exports = router
