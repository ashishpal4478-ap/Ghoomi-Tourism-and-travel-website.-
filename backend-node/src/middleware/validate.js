/**
 * Express middleware that validates req.body using a Zod schema
 * and stores the sanitized parsed object on req.validatedBody.
 */
function validateBody(schema, defaultErrorMessage = 'Invalid information. Please check your details.') {
  return function zodBodyMiddleware(req, res, next) {
    const raw = req.body && typeof req.body === 'object' ? req.body : {}
    const parsed = schema.safeParse(raw)
    if (!parsed.success) {
      const firstIssue = parsed.error.issues && parsed.error.issues[0]
      const message =
        firstIssue && firstIssue.code === 'custom' && firstIssue.message
          ? firstIssue.message
          : defaultErrorMessage
      return res.status(400).json({
        success: false,
        message,
      })
    }
    req.validatedBody = parsed.data
    return next()
  }
}

module.exports = { validateBody }
