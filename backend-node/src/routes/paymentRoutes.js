const express = require('express')
const { requireDatabase } = require('../middleware/dbReady')
const { requireAuth } = require('../middleware/auth')
const { listPayments, processPaymentDisabled } = require('../controllers/paymentController')

const router = express.Router()

router.get('/', requireDatabase, requireAuth, listPayments)
router.post('/', requireDatabase, requireAuth, processPaymentDisabled)

module.exports = router
