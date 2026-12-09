const crypto = require('crypto')
const bcrypt = require('bcryptjs')

const OTP_EXPIRY_MS = 10 * 60 * 1000
const MOBILE_OTP_EXPIRY_MS = 5 * 60 * 1000
const OTP_COOLDOWN_SECONDS = 60
const OTP_MAX_ATTEMPTS = 5

const sharedUnknownCooldowns = new Map()

function getUnknownCooldownRemaining(purpose, identifier, now = Date.now()) {
  const key = `${purpose}:${String(identifier || '').trim().toLowerCase()}`
  const untilMs = sharedUnknownCooldowns.get(key)
  if (!untilMs || untilMs <= now) {
    sharedUnknownCooldowns.delete(key)
    return 0
  }
  return Math.max(1, Math.ceil((untilMs - now) / 1000))
}

function recordUnknownCooldown(purpose, identifier, now = Date.now()) {
  if (sharedUnknownCooldowns.size > 5000) {
    for (const [k, exp] of sharedUnknownCooldowns.entries()) {
      if (exp <= now) sharedUnknownCooldowns.delete(k)
    }
  }
  const key = `${purpose}:${String(identifier || '').trim().toLowerCase()}`
  sharedUnknownCooldowns.set(key, now + OTP_COOLDOWN_SECONDS * 1000)
}

async function equalizeOtpTiming() {
  await bcrypt.hash('000000', 10).catch(() => {})
}

async function generateOtpRecord(now = Date.now(), expiryMs = OTP_EXPIRY_MS) {
  const otp = String(crypto.randomInt(100000, 1000000))
  const otpHash = await bcrypt.hash(otp, 10)
  return {
    otp,
    record: {
      otpHash,
      expiresAt: new Date(now + expiryMs),
      attempts: 0,
      used: false,
      lastSentAt: new Date(now),
    },
  }
}

function getCooldownRemainingSeconds(record, now = Date.now()) {
  const lastSent = record?.lastSentAt ? new Date(record.lastSentAt).getTime() : 0
  if (!lastSent) return 0
  const elapsedSec = Math.floor((now - lastSent) / 1000)
  return elapsedSec < OTP_COOLDOWN_SECONDS ? OTP_COOLDOWN_SECONDS - elapsedSec : 0
}

async function verifyUserOtpField(user, fieldName, otp) {
  const record = user?.[fieldName]
  if (!record || !record.otpHash || record.used) {
    return { ok: false, status: 400, message: 'Invalid or expired verification code.' }
  }

  if (!record.expiresAt || new Date(record.expiresAt).getTime() <= Date.now()) {
    return { ok: false, status: 400, message: 'Verification code has expired. Please request a new OTP.' }
  }

  if ((record.attempts || 0) >= OTP_MAX_ATTEMPTS) {
    return { ok: false, status: 429, message: 'Too many invalid OTP attempts. Please request a new OTP.' }
  }

  const matches = await bcrypt.compare(otp, record.otpHash)
  if (!matches) {
    user[fieldName].attempts = (record.attempts || 0) + 1
    await user.save()
    if (user[fieldName].attempts >= OTP_MAX_ATTEMPTS) {
      return { ok: false, status: 429, message: 'Too many invalid OTP attempts. Please request a new OTP.' }
    }
    return { ok: false, status: 400, message: 'Invalid or expired verification code.' }
  }

  user[fieldName].used = true
  await user.save()
  return { ok: true }
}

/**
 * Generates and persists a hashed OTP onto `user[fieldName]`, invokes `sendFn`,
 * and rolls back the OTP (plus any extra fields) cleanly if delivery fails.
 */
async function dispatchUserOtp({
  user,
  fieldName,
  expiryMs = OTP_EXPIRY_MS,
  sendFn,
  unconfiguredCode,
  deliveryFailureMessage,
  beforeSave,
  onRollback,
}) {
  const remainingSec = getCooldownRemainingSeconds(user[fieldName])
  if (remainingSec > 0) {
    return {
      ok: false,
      status: 429,
      body: {
        success: false,
        message: `Please wait ${remainingSec}s before requesting another OTP.`,
        retryAfterSeconds: remainingSec,
      },
    }
  }

  const prevRecord = user[fieldName] ? user[fieldName].toObject?.() || { ...user[fieldName] } : undefined
  const { otp, record } = await generateOtpRecord(Date.now(), expiryMs)
  if (typeof beforeSave === 'function') {
    beforeSave(user, record)
  }
  user[fieldName] = record
  await user.save()

  try {
    await sendFn(user, otp)
    return { ok: true }
  } catch (deliveryErr) {
    user[fieldName] = prevRecord
    if (typeof onRollback === 'function') {
      onRollback(user)
    }
    await user.save().catch(() => {})
    if (deliveryErr && deliveryErr.code === unconfiguredCode) {
      return {
        ok: false,
        status: 503,
        body: {
          success: false,
          message: deliveryErr.message,
        },
      }
    }
    return {
      ok: false,
      status: 502,
      body: {
        success: false,
        message: deliveryFailureMessage,
      },
    }
  }
}

module.exports = {
  OTP_EXPIRY_MS,
  MOBILE_OTP_EXPIRY_MS,
  OTP_COOLDOWN_SECONDS,
  OTP_MAX_ATTEMPTS,
  getUnknownCooldownRemaining,
  recordUnknownCooldown,
  equalizeOtpTiming,
  generateOtpRecord,
  getCooldownRemainingSeconds,
  verifyUserOtpField,
  dispatchUserOtp,
}
