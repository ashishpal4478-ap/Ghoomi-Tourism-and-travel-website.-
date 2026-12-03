const express = require('express')
const mongoose = require('mongoose')
const Review = require('../models/Review')
const Package = require('../models/Package')
const { requireDatabase } = require('../middleware/dbReady')
const { requireAuth } = require('../middleware/auth')
const { sanitizeText } = require('../utils/normalize')

const router = express.Router()

router.get('/', requireDatabase, async (_req, res, next) => {
  try {
    const rows = await Review.find()
      .sort({ createdAt: -1 })
      .limit(50)
      .populate('user', 'name')
      .lean()

    const reviews = rows.map((r) => ({
      id: r._id.toString(),
      authorName: r.user && r.user.name ? r.user.name : 'GHOOMI Traveller',
      destinationOrService: r.destinationOrService,
      rating: r.rating,
      title: r.title,
      comment: r.comment,
      createdAt: r.createdAt,
    }))

    return res.status(200).json({
      success: true,
      reviews,
    })
  } catch (err) {
    return next(err)
  }
})

router.post('/', requireDatabase, requireAuth, async (req, res, next) => {
  try {
    const body = req.body || {}
    const destinationOrService = sanitizeText(body.destinationOrService, 160)
    const rating = Number(body.rating)
    const title = sanitizeText(body.title || '', 140)
    const comment = sanitizeText(body.comment, 1500)

    if (
      !destinationOrService ||
      !Number.isInteger(rating) ||
      rating < 1 ||
      rating > 5 ||
      !comment ||
      comment.length < 5
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid information. Please check your details.',
      })
    }

    let packageId = null
    if (body.packageId && mongoose.Types.ObjectId.isValid(body.packageId)) {
      const pkg = await Package.findById(body.packageId).select('_id')
      if (pkg) packageId = pkg._id
    }

    const review = await Review.create({
      user: req.user._id,
      packageId,
      destinationOrService,
      rating,
      title,
      comment,
    })

    return res.status(201).json({
      success: true,
      message: 'Review submitted successfully!',
      review: {
        id: review._id.toString(),
        authorName: req.user.name,
        destinationOrService: review.destinationOrService,
        rating: review.rating,
        title: review.title,
        comment: review.comment,
        createdAt: review.createdAt,
      },
    })
  } catch (err) {
    return next(err)
  }
})

module.exports = router
