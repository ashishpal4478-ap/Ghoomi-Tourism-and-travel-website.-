const Review = require('../models/Review')
const { resolveOptionalPackageId } = require('../utils/packageRef')
const { sendSuccess, sendError } = require('../utils/apiResponse')

async function listReviews(_req, res, next) {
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

    return sendSuccess(res, 200, { reviews })
  } catch (err) {
    return next(err)
  }
}

async function createReview(req, res, next) {
  try {
    const { destinationOrService, rating, title, comment, packageId: rawPackageId } = req.validatedBody

    const pkgCheck = await resolveOptionalPackageId(rawPackageId)
    if (!pkgCheck.ok) {
      return sendError(res, pkgCheck.status, pkgCheck.message)
    }

    const review = await Review.create({
      user: req.user._id,
      packageId: pkgCheck.packageId,
      destinationOrService,
      rating,
      title,
      comment,
    })

    return sendSuccess(res, 201, {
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
}

module.exports = {
  listReviews,
  createReview,
}
