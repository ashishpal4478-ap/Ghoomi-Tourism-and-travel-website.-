const express = require('express')
const Review = require('../models/Review')
const { requireDatabase } = require('../middleware/dbReady')
const { requireAuth } = require('../middleware/auth')
const { validateBody } = require('../middleware/validate')
const { createReviewSchema } = require('../utils/schemas')
const { resolveOptionalPackageId } = require('../utils/packageRef')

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

router.post('/', requireDatabase, requireAuth, validateBody(createReviewSchema), async (req, res, next) => {
  try {
    const { destinationOrService, rating, title, comment, packageId: rawPackageId } = req.validatedBody

    const pkgCheck = await resolveOptionalPackageId(rawPackageId)
    if (!pkgCheck.ok) {
      return res.status(pkgCheck.status).json({
        success: false,
        message: pkgCheck.message,
      })
    }
    const packageId = pkgCheck.packageId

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
