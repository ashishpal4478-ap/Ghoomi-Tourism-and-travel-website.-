const bcrypt = require('bcryptjs')
const User = require('../models/User')
const AuditLog = require('../models/AuditLog')
const {
  MFA_CHALLENGE_COOKIE,
  setSessionCookie,
  clearMfaChallengeCookie,
  verifyMfaChallengeToken,
} = require('../middleware/auth')
const { sendSuccess, sendError } = require('../utils/apiResponse')
const {
  PENDING_MFA_TTL_MS,
  generateTotpSecret,
  buildOtpAuthUri,
  verifyTotpCode,
  encryptTotpSecret,
  decryptTotpSecret,
  generateRecoveryCodes,
  hashRecoveryCode,
  consumeRecoveryCode,
} = require('../utils/totp')

const MFA_STEPUP_DISABLE_MAX_AGE_SEC = 15 * 60

function loadMfaUserById(userId) {
  return User.findById(userId).select(
    '+passwordHash +mfa.secretEncrypted +mfa.pendingSecretEncrypted +mfa.pendingCreatedAt +mfa.lastUsedStep +mfa.recoveryCodeHashes'
  )
}

async function getMfaStatus(req, res, next) {
  try {
    const user = await User.findById(req.user._id).select('+mfa.recoveryCodeHashes')
    if (!user) {
      return sendError(res, 404, 'Account not found.')
    }
    return sendSuccess(res, 200, {
      mfaEnabled: Boolean(user.mfa && user.mfa.enabled),
      enrolledAt: user.mfa?.enrolledAt || null,
      recoveryCodesRemaining: Array.isArray(user.mfa?.recoveryCodeHashes)
        ? user.mfa.recoveryCodeHashes.length
        : 0,
    })
  } catch (err) {
    return next(err)
  }
}

async function setupMfa(req, res, next) {
  try {
    const user = await loadMfaUserById(req.user._id)
    if (!user) {
      return sendError(res, 404, 'Account not found.')
    }
    if (user.mfa && user.mfa.enabled) {
      return sendError(res, 409, 'Two-factor authentication is already enabled on this account.')
    }

    const secret = generateTotpSecret()
    const otpauthUri = buildOtpAuthUri({ secret, accountName: user.email })

    user.mfa = user.mfa || {}
    user.mfa.pendingSecretEncrypted = encryptTotpSecret(secret)
    user.mfa.pendingCreatedAt = new Date()
    await user.save()

    return sendSuccess(res, 200, {
      message: 'Scan or enter this secret into your authenticator app, then verify with a 6-digit code.',
      secret,
      otpauthUri,
      expiresInSeconds: Math.floor(PENDING_MFA_TTL_MS / 1000),
    })
  } catch (err) {
    return next(err)
  }
}

async function enableMfa(req, res, next) {
  try {
    const { totpCode } = req.validatedBody
    const user = await loadMfaUserById(req.user._id)
    if (!user) {
      return sendError(res, 404, 'Account not found.')
    }
    if (user.mfa && user.mfa.enabled) {
      return sendError(res, 409, 'Two-factor authentication is already enabled.')
    }
    if (!user.mfa?.pendingSecretEncrypted || !user.mfa?.pendingCreatedAt) {
      return sendError(res, 400, 'Please initiate MFA setup first.')
    }

    const ageMs = Date.now() - new Date(user.mfa.pendingCreatedAt).getTime()
    if (ageMs > PENDING_MFA_TTL_MS) {
      user.mfa.pendingSecretEncrypted = undefined
      user.mfa.pendingCreatedAt = undefined
      await user.save()
      return sendError(res, 400, 'Pending MFA setup expired. Please start setup again.')
    }

    const pendingSecret = decryptTotpSecret(user.mfa.pendingSecretEncrypted)
    const verification = verifyTotpCode(pendingSecret, totpCode)
    if (!verification.valid) {
      return sendError(res, 400, 'Invalid authenticator code. Please try again.')
    }

    const recoveryCodes = generateRecoveryCodes(8)
    user.mfa.enabled = true
    user.mfa.enrolledAt = new Date()
    user.mfa.lastUsedStep = verification.matchedStep
    user.mfa.secretEncrypted = encryptTotpSecret(pendingSecret)
    user.mfa.pendingSecretEncrypted = undefined
    user.mfa.pendingCreatedAt = undefined
    user.mfa.recoveryCodeHashes = recoveryCodes.map(hashRecoveryCode)
    await user.save()

    setSessionCookie(res, user, false, { mfaVerified: true })

    if (user.role === 'ADMIN') {
      await AuditLog.create({
        actor: user._id,
        actorRole: 'ADMIN',
        action: 'ADMIN_MFA_ENABLED',
        targetModel: 'User',
        targetId: user._id.toString(),
        metadata: { mfaEnabled: true },
        requestIp: typeof req.ip === 'string' ? req.ip.slice(0, 100) : '',
        userAgent: typeof req.headers?.['user-agent'] === 'string' ? req.headers['user-agent'].slice(0, 300) : '',
      }).catch(() => {})
    }

    return sendSuccess(res, 200, {
      message: 'Two-factor authentication enabled. Save your recovery codes in a safe place.',
      mfaEnabled: true,
      recoveryCodes,
      user: user.toSafeJSON(),
    })
  } catch (err) {
    return next(err)
  }
}

async function verifyMfaChallenge(req, res, next) {
  try {
    const challengeToken = req.cookies && req.cookies[MFA_CHALLENGE_COOKIE]
    if (!challengeToken) {
      return sendError(res, 401, 'No active two-factor authentication challenge.')
    }

    let decoded
    try {
      decoded = verifyMfaChallengeToken(challengeToken)
    } catch {
      decoded = null
    }
    if (!decoded) {
      clearMfaChallengeCookie(res)
      return sendError(res, 401, 'Your two-factor challenge expired. Please sign in again.')
    }

    const user = await loadMfaUserById(decoded.sub)
    if (!user || !user.isActive || !user.mfa?.enabled || !user.mfa?.secretEncrypted) {
      clearMfaChallengeCookie(res)
      return sendError(res, 401, 'Invalid two-factor authentication challenge.')
    }

    const tokenVersion = Number.isInteger(user.tokenVersion) ? user.tokenVersion : 0
    if ((typeof decoded.tv === 'number' ? decoded.tv : 0) !== tokenVersion) {
      clearMfaChallengeCookie(res)
      return sendError(res, 401, 'Your session was invalidated. Please sign in again.')
    }

    const { code } = req.validatedBody
    let verified = false
    let usedRecoveryCode = false

    const secret = decryptTotpSecret(user.mfa.secretEncrypted)
    const totpCheck = verifyTotpCode(secret, code, { lastUsedStep: user.mfa.lastUsedStep ?? -1 })
    if (totpCheck.valid) {
      verified = true
      user.mfa.lastUsedStep = totpCheck.matchedStep
    } else {
      const recoveryCheck = consumeRecoveryCode(user.mfa.recoveryCodeHashes, code)
      if (recoveryCheck.matched) {
        verified = true
        usedRecoveryCode = true
        user.mfa.recoveryCodeHashes = recoveryCheck.remainingHashes
      }
    }

    if (!verified) {
      return sendError(res, 401, 'Invalid authenticator or recovery code.')
    }

    user.lastLoginAt = new Date()
    await user.save()

    clearMfaChallengeCookie(res)
    setSessionCookie(res, user, Boolean(decoded.rememberMe), { mfaVerified: true })

    return sendSuccess(res, 200, {
      message: 'Login successful!',
      usedRecoveryCode,
      recoveryCodesRemaining: user.mfa.recoveryCodeHashes.length,
      user: user.toSafeJSON(),
    })
  } catch (err) {
    return next(err)
  }
}

async function regenerateRecoveryCodes(req, res, next) {
  try {
    const { code } = req.validatedBody
    const user = await loadMfaUserById(req.user._id)
    if (!user || !user.mfa?.enabled || !user.mfa?.secretEncrypted) {
      return sendError(res, 400, 'Two-factor authentication is not enabled.')
    }

    const secret = decryptTotpSecret(user.mfa.secretEncrypted)
    const totpCheck = verifyTotpCode(secret, code, { lastUsedStep: user.mfa.lastUsedStep ?? -1 })
    if (!totpCheck.valid) {
      return sendError(res, 401, 'Valid authenticator code required to regenerate recovery codes.')
    }

    const recoveryCodes = generateRecoveryCodes(8)
    user.mfa.lastUsedStep = totpCheck.matchedStep
    user.mfa.recoveryCodeHashes = recoveryCodes.map(hashRecoveryCode)
    await user.save()

    return sendSuccess(res, 200, {
      message: 'Recovery codes regenerated. Previous codes are no longer valid.',
      recoveryCodes,
    })
  } catch (err) {
    return next(err)
  }
}

async function disableMfa(req, res, next) {
  try {
    const { password, code } = req.validatedBody
    const user = await loadMfaUserById(req.user._id)
    if (!user || !user.mfa?.enabled || !user.mfa?.secretEncrypted) {
      return sendError(res, 400, 'Two-factor authentication is not enabled.')
    }

    const hasLocalProvider = !Array.isArray(user.authProviders) || user.authProviders.includes('local')
    if (hasLocalProvider) {
      if (!password) {
        return sendError(res, 400, 'Current password is required to disable two-factor authentication.')
      }
      const passwordMatches = await bcrypt.compare(password, user.passwordHash)
      if (!passwordMatches) {
        return sendError(res, 401, 'Current password is incorrect.')
      }
    } else {
      const iat = req.authClaims && typeof req.authClaims.iat === 'number' ? req.authClaims.iat : 0
      const ageSec = iat ? Math.floor(Date.now() / 1000) - iat : Infinity
      if (ageSec > MFA_STEPUP_DISABLE_MAX_AGE_SEC) {
        return sendError(res, 401, 'Please sign in again before disabling two-factor authentication.')
      }
    }

    const secret = decryptTotpSecret(user.mfa.secretEncrypted)
    const totpCheck = verifyTotpCode(secret, code, { lastUsedStep: user.mfa.lastUsedStep ?? -1 })
    let validCode = totpCheck.valid
    if (!validCode) {
      const recoveryCheck = consumeRecoveryCode(user.mfa.recoveryCodeHashes, code)
      validCode = recoveryCheck.matched
    }
    if (!validCode) {
      return sendError(res, 401, 'Invalid authenticator or recovery code.')
    }

    user.mfa.enabled = false
    user.mfa.enrolledAt = null
    user.mfa.lastUsedStep = -1
    user.mfa.secretEncrypted = undefined
    user.mfa.pendingSecretEncrypted = undefined
    user.mfa.pendingCreatedAt = undefined
    user.mfa.recoveryCodeHashes = []
    await user.save()

    setSessionCookie(res, user, false, { mfaVerified: false })

    if (user.role === 'ADMIN') {
      await AuditLog.create({
        actor: user._id,
        actorRole: 'ADMIN',
        action: 'ADMIN_MFA_DISABLED',
        targetModel: 'User',
        targetId: user._id.toString(),
        metadata: { mfaEnabled: false },
        requestIp: typeof req.ip === 'string' ? req.ip.slice(0, 100) : '',
        userAgent: typeof req.headers?.['user-agent'] === 'string' ? req.headers['user-agent'].slice(0, 300) : '',
      }).catch(() => {})
    }

    return sendSuccess(res, 200, {
      message: 'Two-factor authentication has been disabled.',
      mfaEnabled: false,
      user: user.toSafeJSON(),
    })
  } catch (err) {
    return next(err)
  }
}

module.exports = {
  getMfaStatus,
  setupMfa,
  enableMfa,
  verifyMfaChallenge,
  regenerateRecoveryCodes,
  disableMfa,
}
