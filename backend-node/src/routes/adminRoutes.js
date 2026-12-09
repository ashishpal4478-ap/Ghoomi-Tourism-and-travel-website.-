const express = require('express')
const mongoose = require('mongoose')

const User = require('../models/User')
const ContactMessage = require('../models/ContactMessage')
const AuditLog = require('../models/AuditLog')
const { Provider } = require('../models/Provider')
const { requireDatabase } = require('../middleware/dbReady')
const { requireAuth } = require('../middleware/auth')
const { requireRole } = require('../middleware/role')
const { validateBody } = require('../middleware/validate')
const {
  adminContactStatusSchema,
  adminUserStatusSchema,
  adminProviderUpdateSchema,
} = require('../utils/schemas')

const router = express.Router()

const ADMIN_STEPUP_MAX_AGE_SEC = 15 * 60

function requireRecentAdminAuth(req, res, next) {
  const iat = req.authClaims && typeof req.authClaims.iat === 'number' ? req.authClaims.iat : 0
  const ageSec = iat ? Math.floor(Date.now() / 1000) - iat : Infinity
  if (ageSec > ADMIN_STEPUP_MAX_AGE_SEC) {
    return res.status(401).json({
      success: false,
      code: 'ADMIN_STEPUP_REQUIRED',
      message: 'Please re-authenticate before performing sensitive administrative actions.',
    })
  }
  return next()
}

router.use(requireDatabase, requireAuth, requireRole('ADMIN'))
router.use((req, res, next) => {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    return requireRecentAdminAuth(req, res, next)
  }
  return next()
})

async function writeAudit({ req, action, targetModel, targetId, metadata = {} }) {
  const rawIp = typeof req.ip === 'string' ? req.ip.slice(0, 100) : ''
  const rawUa = typeof req.headers?.['user-agent'] === 'string' ? req.headers['user-agent'].slice(0, 300) : ''
  return AuditLog.create({
    actor: req.user._id,
    actorRole: 'ADMIN',
    action,
    targetModel,
    targetId: String(targetId),
    metadata,
    requestIp: rawIp,
    userAgent: rawUa,
  })
}

router.get('/audit-logs', async (req, res, next) => {
  try {
    const rawLimit = Number(req.query.limit)
    const limit = Number.isInteger(rawLimit) && rawLimit >= 1 && rawLimit <= 100 ? rawLimit : 50
    const logs = await AuditLog.find()
      .sort({ createdAt: -1 })
      .limit(limit)
      .populate('actor', 'name email role')
      .lean()

    const formatted = logs.map((l) => ({
      id: l._id.toString(),
      actorId: l.actor?._id ? l.actor._id.toString() : String(l.actor),
      actorEmail: l.actor?.email || '',
      actorRole: l.actorRole,
      action: l.action,
      targetModel: l.targetModel,
      targetId: l.targetId,
      metadata: l.metadata || {},
      requestIp: l.requestIp || '',
      userAgent: l.userAgent || '',
      createdAt: l.createdAt,
    }))

    return res.status(200).json({
      success: true,
      data: formatted,
      auditLogs: formatted,
    })
  } catch (err) {
    return next(err)
  }
})

router.get('/users', async (req, res, next) => {
  try {
    const filter = {}
    if (typeof req.query.role === 'string' && req.query.role.trim()) {
      const role = req.query.role.trim().toUpperCase()
      if (!['USER', 'PARTNER_APPLICANT', 'ADMIN'].includes(role)) {
        return res.status(400).json({ success: false, message: 'Invalid role filter.' })
      }
      filter.role = role
    }
    if (req.query.isActive === 'true') filter.isActive = true
    if (req.query.isActive === 'false') filter.isActive = false

    const users = await User.find(filter).sort({ createdAt: -1 }).limit(100)
    const safeUsers = users.map((u) => u.toSafeJSON())
    return res.status(200).json({
      success: true,
      data: safeUsers,
      users: safeUsers,
    })
  } catch (err) {
    return next(err)
  }
})

router.patch(
  '/users/:id/status',
  validateBody(adminUserStatusSchema),
  async (req, res, next) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(404).json({ success: false, message: 'User not found.' })
      }
      if (req.params.id === req.user._id.toString() && req.validatedBody.isActive === false) {
        return res.status(400).json({
          success: false,
          message: 'Administrators cannot deactivate their own active session account.',
        })
      }

      const target = await User.findById(req.params.id)
      if (!target) {
        return res.status(404).json({ success: false, message: 'User not found.' })
      }
      if (target.role === 'ADMIN') {
        return res.status(403).json({
          success: false,
          code: 'PEER_ADMIN_PROTECTED',
          message: 'Peer administrator accounts cannot be modified through this endpoint.',
        })
      }

      const previousStatus = Boolean(target.isActive)
      target.isActive = req.validatedBody.isActive
      if (!target.isActive) {
        target.tokenVersion = (Number.isInteger(target.tokenVersion) ? target.tokenVersion : 0) + 1
      }
      await target.save()

      await writeAudit({
        req,
        action: 'USER_STATUS_UPDATED',
        targetModel: 'User',
        targetId: target._id,
        metadata: { previousStatus, nextStatus: target.isActive },
      })

      const safeUser = target.toSafeJSON()
      return res.status(200).json({
        success: true,
        message: 'User status updated successfully.',
        data: safeUser,
        user: safeUser,
      })
    } catch (err) {
      return next(err)
    }
  }
)

router.get('/contacts', async (req, res, next) => {
  try {
    const filter = {}
    if (typeof req.query.status === 'string' && req.query.status.trim()) {
      const status = req.query.status.trim().toUpperCase()
      if (!['NEW', 'IN_REVIEW', 'RESOLVED'].includes(status)) {
        return res.status(400).json({ success: false, message: 'Invalid contact status filter.' })
      }
      filter.status = status
    }

    const rows = await ContactMessage.find(filter).sort({ createdAt: -1 }).limit(100).lean()
    const messages = rows.map((row) => ({
      id: row._id.toString(),
      userId: row.user ? row.user.toString() : null,
      name: row.name,
      email: row.email,
      phone: row.phone,
      subject: row.subject,
      message: row.message,
      status: row.status,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    }))

    return res.status(200).json({
      success: true,
      data: messages,
      messages,
    })
  } catch (err) {
    return next(err)
  }
})

router.patch(
  '/contact/:id',
  validateBody(adminContactStatusSchema),
  async (req, res, next) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(404).json({ success: false, message: 'Contact inquiry not found.' })
      }

      const contact = await ContactMessage.findById(req.params.id)
      if (!contact) {
        return res.status(404).json({ success: false, message: 'Contact inquiry not found.' })
      }

      const previousStatus = contact.status
      contact.status = req.validatedBody.status
      await contact.save()

      await writeAudit({
        req,
        action: 'CONTACT_STATUS_UPDATED',
        targetModel: 'ContactMessage',
        targetId: contact._id,
        metadata: { previousStatus, nextStatus: contact.status },
      })

      const formatted = {
        id: contact._id.toString(),
        name: contact.name,
        email: contact.email,
        phone: contact.phone,
        subject: contact.subject,
        message: contact.message,
        status: contact.status,
        createdAt: contact.createdAt,
        updatedAt: contact.updatedAt,
      }

      return res.status(200).json({
        success: true,
        message: 'Contact inquiry status updated successfully.',
        data: formatted,
        contactMessage: formatted,
      })
    } catch (err) {
      return next(err)
    }
  }
)

router.get('/providers', async (_req, res, next) => {
  try {
    const providers = await Provider.find().sort({ vertical: 1, code: 1 }).lean()
    return res.status(200).json({
      success: true,
      data: providers,
      providers,
    })
  } catch (err) {
    return next(err)
  }
})

router.patch(
  '/providers/:code',
  validateBody(adminProviderUpdateSchema),
  async (req, res, next) => {
    try {
      const code = String(req.params.code || '').trim().toUpperCase()
      const provider = await Provider.findOne({ code })
      if (!provider) {
        return res.status(404).json({ success: false, message: 'Provider entry not found.' })
      }

      if (req.validatedBody.notes !== undefined) provider.notes = req.validatedBody.notes
      if (req.validatedBody.isActive !== undefined) provider.isActive = req.validatedBody.isActive
      await provider.save()

      await writeAudit({
        req,
        action: 'PROVIDER_REGISTRY_UPDATED',
        targetModel: 'Provider',
        targetId: provider.code,
        metadata: { isActive: provider.isActive },
      })

      return res.status(200).json({
        success: true,
        message: 'Provider configuration updated.',
        data: provider,
        provider,
      })
    } catch (err) {
      return next(err)
    }
  }
)

module.exports = router
