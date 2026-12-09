const express = require('express')
const { requireDatabase } = require('../middleware/dbReady')
const { listPackages, getPackageBySlug } = require('../controllers/packageController')

const router = express.Router()

router.get('/', requireDatabase, listPackages)
router.get('/:slug', requireDatabase, getPackageBySlug)

module.exports = router
