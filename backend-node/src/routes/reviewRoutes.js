const express = require('express')
const { requireDatabase } = require('../middleware/dbReady')
const { requireAuth } = require('../middleware/auth')
const { validateBody } = require('../middleware/validate')
const { createReviewSchema } = require('../validators')
const { listReviews, createReview } = require('../controllers/reviewController')

const router = express.Router()

router.get('/', requireDatabase, listReviews)
router.post('/', requireDatabase, requireAuth, validateBody(createReviewSchema), createReview)

module.exports = router
