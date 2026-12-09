const express = require('express')
const { requireDatabase } = require('../middleware/dbReady')
const { requireAuth } = require('../middleware/auth')
const { listNotifications, markNotificationRead } = require('../controllers/notificationController')

const router = express.Router()

router.get('/', requireDatabase, requireAuth, listNotifications)
router.patch('/:id/read', requireDatabase, requireAuth, markNotificationRead)

module.exports = router
