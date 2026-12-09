const express = require('express')
const { requireDatabase } = require('../middleware/dbReady')
const { optionalAuth, requireAuth } = require('../middleware/auth')
const { validateBody } = require('../middleware/validate')
const { createContactSchema } = require('../validators')
const { submitContact, listMyContacts } = require('../controllers/contactController')

const router = express.Router()

router.post('/', requireDatabase, optionalAuth, validateBody(createContactSchema), submitContact)
router.get('/my', requireDatabase, requireAuth, listMyContacts)

module.exports = router
