const express = require('express')
const Package = require('../models/Package')
const { requireDatabase } = require('../middleware/dbReady')

const router = express.Router()

router.get('/', requireDatabase, async (req, res, next) => {
  try {
    const filter = { isActive: true }
    if (typeof req.query.category === 'string' && req.query.category.trim()) {
      filter.category = req.query.category.trim()
    }
    const packages = await Package.find(filter).sort({ createdAt: -1 }).lean()
    return res.status(200).json({
      success: true,
      packages,
    })
  } catch (err) {
    return next(err)
  }
})

module.exports = router
