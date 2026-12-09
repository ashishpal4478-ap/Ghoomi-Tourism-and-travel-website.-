const crypto = require('crypto')
const env = require('../config/env')

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
const PENDING_MFA_TTL_MS = 15 * 60 * 1000
const TOTP_STEP_SECONDS = 30
const TOTP_DIGITS = 6

let cachedEncryptionKeySecret = null
let cachedEncryptionKey = null

function getEncryptionKey() {
  const secret = env.jwtSecret || 'fallback-dev-only'
  if (cachedEncryptionKey && cachedEncryptionKeySecret === secret) {
    return cachedEncryptionKey
  }
  cachedEncryptionKeySecret = secret
  cachedEncryptionKey = crypto.scryptSync(secret, 'ghoomi-totp-aes-key-v1', 32)
  return cachedEncryptionKey
}

function base32Encode(buffer) {
  let bits = 0
  let value = 0
  let output = ''
  for (const byte of buffer) {
    value = (value << 8) | byte
    bits += 8
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31]
      bits -= 5
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31]
  }
  return output
}

function base32Decode(base32) {
  const clean = String(base32 || '')
    .toUpperCase()
    .replace(/[\s=-]/g, '')
  let bits = 0
  let value = 0
  const bytes = []
  for (const char of clean) {
    const idx = BASE32_ALPHABET.indexOf(char)
    if (idx === -1) {
      throw new Error('INVALID_BASE32_SECRET')
    }
    value = (value << 5) | idx
    bits += 5
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff)
      bits -= 8
    }
  }
  return Buffer.from(bytes)
}

function generateTotpSecret() {
  return base32Encode(crypto.randomBytes(20))
}

function buildOtpAuthUri({ secret, accountName, issuer = 'Ghoomi' }) {
  const encodedIssuer = encodeURIComponent(issuer)
  const encodedAccount = encodeURIComponent(accountName || 'user')
  return `otpauth://totp/${encodedIssuer}:${encodedAccount}?secret=${encodeURIComponent(secret)}&issuer=${encodedIssuer}&algorithm=SHA1&digits=${TOTP_DIGITS}&period=${TOTP_STEP_SECONDS}`
}

function hotpForCounter(secret, counter) {
  const key = base32Decode(secret)
  const counterBuf = Buffer.alloc(8)
  const high = Math.floor(counter / 0x100000000)
  const low = counter >>> 0
  counterBuf.writeUInt32BE(high, 0)
  counterBuf.writeUInt32BE(low, 4)

  const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest()
  const offset = hmac[hmac.length - 1] & 0x0f
  const binCode =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff)
  return String(binCode % 10 ** TOTP_DIGITS).padStart(TOTP_DIGITS, '0')
}

function generateTotpCode(secret, timeMs = Date.now(), stepSec = TOTP_STEP_SECONDS) {
  const counter = Math.floor(timeMs / 1000 / stepSec)
  return hotpForCounter(secret, counter)
}

function safeEquals(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8')
  const bufB = Buffer.from(String(b || ''), 'utf8')
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

/**
 * Verifies a 6-digit TOTP code across [-window, +window] steps while rejecting
 * any step already consumed (<= lastUsedStep) to prevent code replay.
 */
function verifyTotpCode(secret, code, { window = 1, timeMs = Date.now(), lastUsedStep = -1 } = {}) {
  const cleanCode = String(code || '').trim()
  if (!/^\d{6}$/.test(cleanCode)) {
    return { valid: false, matchedStep: -1 }
  }
  const currentStep = Math.floor(timeMs / 1000 / TOTP_STEP_SECONDS)
  for (let delta = -window; delta <= window; delta += 1) {
    const step = currentStep + delta
    if (step < 0 || step <= lastUsedStep) continue
    const expected = hotpForCounter(secret, step)
    if (safeEquals(expected, cleanCode)) {
      return { valid: true, matchedStep: step }
    }
  }
  return { valid: false, matchedStep: -1 }
}

function encryptTotpSecret(secret) {
  const key = getEncryptionKey()
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv)
  const encrypted = Buffer.concat([cipher.update(String(secret), 'utf8'), cipher.final()])
  const authTag = cipher.getAuthTag()
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`
}

function decryptTotpSecret(payload) {
  if (typeof payload !== 'string' || !payload.includes(':')) {
    throw new Error('INVALID_ENCRYPTED_TOTP_PAYLOAD')
  }
  const [ivHex, tagHex, dataHex] = payload.split(':')
  if (!ivHex || !tagHex || !dataHex) {
    throw new Error('INVALID_ENCRYPTED_TOTP_PAYLOAD')
  }
  const decipher = crypto.createDecipheriv('aes-256-gcm', getEncryptionKey(), Buffer.from(ivHex, 'hex'))
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'))
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final(),
  ])
  return decrypted.toString('utf8')
}

function normalizeRecoveryCode(raw) {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
}

function hashRecoveryCode(code) {
  const normalized = normalizeRecoveryCode(code)
  return crypto.createHash('sha256').update(normalized).digest('hex')
}

function generateRecoveryCodes(count = 8) {
  const codes = []
  for (let i = 0; i < count; i += 1) {
    const hex = crypto.randomBytes(4).toString('hex').toUpperCase()
    codes.push(`${hex.slice(0, 4)}-${hex.slice(4, 8)}`)
  }
  return codes
}

function consumeRecoveryCode(storedHashes, rawCode) {
  const normalized = normalizeRecoveryCode(rawCode)
  if (!normalized || normalized.length !== 8 || !Array.isArray(storedHashes)) {
    return { matched: false, remainingHashes: Array.isArray(storedHashes) ? storedHashes : [] }
  }
  const candidateHash = crypto.createHash('sha256').update(normalized).digest('hex')
  let matchIndex = -1
  for (let i = 0; i < storedHashes.length; i += 1) {
    if (safeEquals(storedHashes[i], candidateHash)) {
      matchIndex = i
      break
    }
  }
  if (matchIndex === -1) {
    return { matched: false, remainingHashes: storedHashes }
  }
  const remainingHashes = storedHashes.filter((_, idx) => idx !== matchIndex)
  return { matched: true, remainingHashes }
}

module.exports = {
  PENDING_MFA_TTL_MS,
  generateTotpSecret,
  buildOtpAuthUri,
  generateTotpCode,
  verifyTotpCode,
  encryptTotpSecret,
  decryptTotpSecret,
  generateRecoveryCodes,
  hashRecoveryCode,
  consumeRecoveryCode,
}
