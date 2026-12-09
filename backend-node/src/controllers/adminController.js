const User = require('../models/User')
const ContactMessage = require('../models/ContactMessage')
const AuditLog = require('../models/AuditLog')
const { Provider } = require('../models/Provider')
const { sendSuccess, sendError, isValidObjectId } = require('../utils/apiResponse')

const ADMIN_STEPUP_MAX_AGE_SEC = 15 * 60

function requireRecentAdminAuth(req, res, next) {
  if (req.user && req.user.mfa && req.user.mfa.enabled && !(req.authClaims && req.authClaims.mfaVerified)) {
    return sendError(
      res,
      401,
      'Two-factor authentication verification is required for administrative actions.',
      { code: 'ADMIN_MFA_REQUIRED' }
    )
  }
  const iat = req.authClaims && typeof req.authClaims.iat === 'number' ? req.authClaims.iat : 0
  const ageSec = iat ? Math.floor(Date.now() / 1000) - iat : Infinity
  if (ageSec > ADMIN_STEPUP_MAX_AGE_SEC) {
    return sendError(
      res,
      401,
      'Please re-authenticate before performing sensitive administrative actions.',
      { code: 'ADMIN_STEPUP_REQUIRED' }
    )
  }
  return next()
}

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

async function listAuditLogs(req, res, next) {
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

    return sendSuccess(res, 200, {
      data: formatted,
      auditLogs: formatted,
    })
  } catch (err) {
    return next(err)
  }
}

async function listUsers(req, res, next) {
  try {
    const filter = {}
    if (typeof req.query.role === 'string' && req.query.role.trim()) {
      const role = req.query.role.trim().toUpperCase()
      if (!['USER', 'PARTNER_APPLICANT', 'ADMIN'].includes(role)) {
        return sendError(res, 400, 'Invalid role filter.')
      }
      filter.role = role
    }
    if (req.query.isActive === 'true') filter.isActive = true
    if (req.query.isActive === 'false') filter.isActive = false

    const users = await User.find(filter).sort({ createdAt: -1 }).limit(100)
    const safeUsers = users.map((u) => u.toSafeJSON())
    return sendSuccess(res, 200, {
      data: safeUsers,
      users: safeUsers,
    })
  } catch (err) {
    return next(err)
  }
}

async function updateUserStatus(req, res, next) {
  try {
    if (!isValidObjectId(req.params.id)) {
      return sendError(res, 404, 'User not found.')
    }
    if (req.params.id === req.user._id.toString() && req.validatedBody.isActive === false) {
      return sendError(res, 400, 'Administrators cannot deactivate their own active session account.')
    }

    const target = await User.findById(req.params.id)
    if (!target) {
      return sendError(res, 404, 'User not found.')
    }
    if (target.role === 'ADMIN') {
      return sendError(
        res,
        403,
        'Peer administrator accounts cannot be modified through this endpoint.',
        { code: 'PEER_ADMIN_PROTECTED' }
      )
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
    return sendSuccess(res, 200, {
      message: 'User status updated successfully.',
      data: safeUser,
      user: safeUser,
    })
  } catch (err) {
    return next(err)
  }
}

async function listContacts(req, res, next) {
  try {
    const filter = {}
    if (typeof req.query.status === 'string' && req.query.status.trim()) {
      const status = req.query.status.trim().toUpperCase()
      if (!['NEW', 'IN_REVIEW', 'RESOLVED'].includes(status)) {
        return sendError(res, 400, 'Invalid contact status filter.')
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

    return sendSuccess(res, 200, {
      data: messages,
      messages,
    })
  } catch (err) {
    return next(err)
  }
}

async function updateContactStatus(req, res, next) {
  try {
    if (!isValidObjectId(req.params.id)) {
      return sendError(res, 404, 'Contact inquiry not found.')
    }

    const contact = await ContactMessage.findById(req.params.id)
    if (!contact) {
      return sendError(res, 404, 'Contact inquiry not found.')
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

    return sendSuccess(res, 200, {
      message: 'Contact inquiry status updated successfully.',
      data: formatted,
      contactMessage: formatted,
    })
  } catch (err) {
    return next(err)
  }
}

async function listProvidersAdmin(_req, res, next) {
  try {
    const providers = await Provider.find().sort({ vertical: 1, code: 1 }).lean()
    return sendSuccess(res, 200, {
      data: providers,
      providers,
    })
  } catch (err) {
    return next(err)
  }
}

async function updateProviderAdmin(req, res, next) {
  try {
    const code = String(req.params.code || '').trim().toUpperCase()
    const provider = await Provider.findOne({ code })
    if (!provider) {
      return sendError(res, 404, 'Provider entry not found.')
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

    return sendSuccess(res, 200, {
      message: 'Provider configuration updated.',
      data: provider,
      provider,
    })
  } catch (err) {
    return next(err)
  }
}

module.exports = {
  requireRecentAdminAuth,
  listAuditLogs,
  listUsers,
  updateUserStatus,
  listContacts,
  updateContactStatus,
  listProvidersAdmin,
  updateProviderAdmin,
}
