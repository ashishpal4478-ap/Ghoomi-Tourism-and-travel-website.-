const fs = require('fs')
const path = require('path')
const test = require('node:test')
const assert = require('node:assert/strict')
const mongoose = require('mongoose')

process.env.NODE_ENV = 'test'

const validators = require('../src/validators')
const legacySchemas = require('../src/utils/schemas')
const { escapeRegex, parsePagination } = require('../src/utils/queryHelpers')
const { sendSuccess, sendError, isValidObjectId } = require('../src/utils/apiResponse')
const { parseDateUtc, validateDateRange } = require('../src/services/tripService')
const {
  OTP_COOLDOWN_SECONDS,
  generateOtpRecord,
  getCooldownRemainingSeconds,
  getUnknownCooldownRemaining,
  recordUnknownCooldown,
} = require('../src/services/otpService')

test('Validators index preserves complete schema export parity with utils/schemas', () => {
  const keys = Object.keys(validators).sort()
  const legacyKeys = Object.keys(legacySchemas).sort()
  assert.deepEqual(keys, legacyKeys)
  assert.ok(keys.includes('registerSchema'))
  assert.ok(keys.includes('createTripSchema'))
  assert.ok(keys.includes('adminUserStatusSchema'))
})

test('queryHelpers safely escapes regex metacharacters and bounds pagination', () => {
  assert.equal(escapeRegex('Goa.*+(test)?[1]'), 'Goa\\.\\*\\+\\(test\\)\\?\\[1\\]')
  assert.deepEqual(parsePagination({ page: '0', limit: '999' }), { page: 1, limit: 20, skip: 0 })
  assert.deepEqual(parsePagination({ page: '3', limit: '25' }), { page: 3, limit: 25, skip: 50 })
  assert.deepEqual(parsePagination({ page: '2', limit: '100' }, { maxLimit: 100 }), {
    page: 2,
    limit: 100,
    skip: 100,
  })
})

test('apiResponse helpers standardize success/error JSON payloads and ObjectId validation', () => {
  const createMockRes = () => {
    const out = { statusCode: 0, payload: null }
    return {
      out,
      status(code) {
        out.statusCode = code
        return this
      },
      json(body) {
        out.payload = body
        return this
      },
    }
  }

  const okRes = createMockRes()
  sendSuccess(okRes, 201, { message: 'Created', item: { id: '1' } })
  assert.equal(okRes.out.statusCode, 201)
  assert.deepEqual(okRes.out.payload, { success: true, message: 'Created', item: { id: '1' } })

  const errRes = createMockRes()
  sendError(errRes, 403, 'Forbidden', { code: 'TEST_CODE' })
  assert.equal(errRes.out.statusCode, 403)
  assert.deepEqual(errRes.out.payload, { success: false, message: 'Forbidden', code: 'TEST_CODE' })

  assert.equal(isValidObjectId(new mongoose.Types.ObjectId().toString()), true)
  assert.equal(isValidObjectId('not-an-id'), false)
  assert.equal(isValidObjectId(''), false)
})

test('tripService parses UTC dates and rejects invalid or >60-day ranges', () => {
  const start = parseDateUtc('2027-01-01')
  const validEnd = parseDateUtc('2027-01-10')
  const sixtyOneEnd = parseDateUtc('2027-03-02')
  assert.deepEqual(validateDateRange(start, validEnd), { ok: true, totalDays: 10 })
  assert.equal(validateDateRange(validEnd, start).ok, false)
  assert.equal(validateDateRange(start, sixtyOneEnd).ok, false)
})

test('otpService generates 6-digit hashed OTPs and tracks cooldown state without cross-router coupling', async () => {
  const now = Date.now()
  const { otp, record } = await generateOtpRecord(now, 5 * 60 * 1000)
  assert.match(otp, /^\d{6}$/)
  assert.ok(record.otpHash && !record.otpHash.includes(otp))
  assert.equal(record.used, false)
  assert.equal(getCooldownRemainingSeconds(record, now + 10 * 1000), OTP_COOLDOWN_SECONDS - 10)
  assert.equal(getCooldownRemainingSeconds(record, now + 70 * 1000), 0)

  const target = `arch-test-${now}@example.com`
  assert.equal(getUnknownCooldownRemaining('arch_unit', target, now), 0)
  recordUnknownCooldown('arch_unit', target, now)
  assert.ok(getUnknownCooldownRemaining('arch_unit', target, now + 1000) > 0)
})

test('Backend routes maintain clean layering with zero route-to-route imports', () => {
  const routesDir = path.resolve(__dirname, '../src/routes')
  const routeFiles = fs.readdirSync(routesDir).filter((f) => f.endsWith('.js'))
  for (const file of routeFiles) {
    const content = fs.readFileSync(path.join(routesDir, file), 'utf8')
    assert.equal(
      /require\(['"]\.\//.test(content),
      false,
      `Route module ${file} should not import sibling route modules directly`
    )
  }
})
