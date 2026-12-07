/**
 * Role-based access control (RBAC) middleware.
 * Must be placed after requireAuth.
 */
function requireRole(...allowedRoles) {
  const allowed = new Set(allowedRoles)
  return function roleGuard(req, res, next) {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Please register or login first.',
      })
    }

    if (!allowed.has(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'You do not have permission to perform this action.',
      })
    }

    return next()
  }
}

module.exports = { requireRole }
