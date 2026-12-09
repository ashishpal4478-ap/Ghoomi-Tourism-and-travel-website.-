const express = require('express')
const { requireDatabase } = require('../middleware/dbReady')
const { requireAuth } = require('../middleware/auth')
const { requireRole } = require('../middleware/role')
const { validateBody } = require('../middleware/validate')
const {
  adminContactStatusSchema,
  adminUserStatusSchema,
  adminProviderUpdateSchema,
} = require('../validators')
const {
  requireRecentAdminAuth,
  listAuditLogs,
  listUsers,
  updateUserStatus,
  listContacts,
  updateContactStatus,
  listProvidersAdmin,
  updateProviderAdmin,
} = require('../controllers/adminController')

const router = express.Router()

router.use(requireDatabase, requireAuth, requireRole('ADMIN'))
router.use((req, res, next) => {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    return requireRecentAdminAuth(req, res, next)
  }
  return next()
})

router.get('/audit-logs', listAuditLogs)
router.get('/users', listUsers)
router.patch('/users/:id/status', validateBody(adminUserStatusSchema), updateUserStatus)
router.get('/contacts', listContacts)
router.patch('/contact/:id', validateBody(adminContactStatusSchema), updateContactStatus)
router.get('/providers', listProvidersAdmin)
router.patch('/providers/:code', validateBody(adminProviderUpdateSchema), updateProviderAdmin)

module.exports = router
