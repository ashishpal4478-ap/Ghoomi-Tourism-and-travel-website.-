const test = require('node:test')
const assert = require('node:assert/strict')
const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')

process.env.NODE_ENV = 'test'

const env = require('../src/config/env')
const {
  normalizeEmail,
  isValidEmail,
  normalizePhone,
  passwordStrengthError,
  sanitizeText,
} = require('../src/utils/normalize')
const { isSmtpConfigured, sendOtpEmail } = require('../src/utils/mailer')
const { requireAuth } = require('../src/middleware/auth')

test('normalizeEmail lowercases and trims email addresses', () => {
  assert.equal(normalizeEmail('  Satyam.Mishra@GMAIL.COM  '), 'satyam.mishra@gmail.com')
  assert.equal(isValidEmail('satyam.mishra@gmail.com'), true)
  assert.equal(isValidEmail('invalid-email'), false)
})

test('normalizePhone normalizes Indian 10-digit and +91 mobile numbers consistently', () => {
  assert.equal(normalizePhone('9876543210'), '+919876543210')
  assert.equal(normalizePhone('91 98765-43210'), '+919876543210')
  assert.equal(normalizePhone('+919876543210'), '+919876543210')
  assert.equal(normalizePhone('12345'), null)
  assert.equal(normalizePhone('abc'), null)
})

test('passwordStrengthError enforces strong passwords and bcrypt hashes securely', async () => {
  assert.ok(passwordStrengthError('weak'))
  assert.ok(passwordStrengthError('weakpassword1!'))
  assert.equal(passwordStrengthError('Ghoomi@2026!'), null)

  const hash = await bcrypt.hash('Ghoomi@2026!', 10)
  assert.notEqual(hash, 'Ghoomi@2026!')
  assert.equal(await bcrypt.compare('Ghoomi@2026!', hash), true)
  assert.equal(await bcrypt.compare('Wrong@2026!', hash), false)
})

test('sanitizeText strips angle brackets and trims length', () => {
  assert.equal(sanitizeText('  <script>Satyam</script>  ', 50), 'scriptSatyam/script')
})

test('OTP mailer refuses fake delivery when SMTP credentials are not configured', async () => {
  if (!isSmtpConfigured()) {
    await assert.rejects(
      () => sendOtpEmail({ to: 'user@example.com', otp: '123456', name: 'Test' }),
      (err) => err && err.code === 'SMTP_NOT_CONFIGURED'
    )
  }
})

test('requireAuth rejects unauthenticated and forged-header requests', async () => {
  let statusCode = null
  let payload = null
  const req = { cookies: {}, headers: { 'x-user-id': 'forged-id' } }
  const res = {
    status(code) {
      statusCode = code
      return this
    },
    json(body) {
      payload = body
      return this
    },
  }

  await requireAuth(req, res, () => {
    assert.fail('next() must not be called for unauthenticated requests')
  })

  assert.equal(statusCode, 401)
  assert.equal(payload.success, false)
  assert.equal(payload.message, 'Please register or login first.')
})

test('JWT session tokens reject tampered signatures', () => {
  const token = jwt.sign({ sub: 'user123', role: 'USER', type: 'session' }, env.jwtSecret, { expiresIn: '1h' })
  const decoded = jwt.verify(token, env.jwtSecret)
  assert.equal(decoded.sub, 'user123')
  assert.throws(() => jwt.verify(token, 'wrong_secret'))
})
