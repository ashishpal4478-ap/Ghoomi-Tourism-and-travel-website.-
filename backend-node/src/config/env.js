const fs = require('fs')
const path = require('path')
const dotenv = require('dotenv')

const envPath = path.resolve(__dirname, '../../.env')
const dotenvResult = dotenv.config({ path: envPath })
// Fill in any process env keys that exist in the shell only as empty/whitespace strings.
if (dotenvResult && dotenvResult.parsed) {
  for (const [k, v] of Object.entries(dotenvResult.parsed)) {
    if (typeof process.env[k] !== 'string' || !process.env[k].trim()) {
      process.env[k] = v
    }
  }
}

function readRawEnvLine(filePath, key) {
  try {
    if (!fs.existsSync(filePath)) return ''
    const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/)
    const prefix = `${key}=`
    const matches = lines.filter((l) => l.startsWith(prefix))
    const line = matches.reverse().find((l) => l.slice(prefix.length).trim().length > 0) || matches[0]
    if (!line) return ''
    let val = line.slice(prefix.length).trim()
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1)
    }
    return val
  } catch {
    return ''
  }
}

const parseOrigins = (raw) =>
  (raw || 'http://localhost:3000')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean)

function normalizeMongoUri(raw) {
  const uri = (raw || '').trim()
  if (!uri) return ''

  const match = uri.match(/^(mongodb(?:\+srv)?:\/\/)(.+)@([^@/]+)(\/.*)?$/)
  if (!match) return uri

  const [, scheme, userInfo, host, pathAndQuery = ''] = match
  const colonIdx = userInfo.indexOf(':')
  if (colonIdx === -1) return uri

  const username = userInfo.slice(0, colonIdx)
  const rawPassword = userInfo.slice(colonIdx + 1)

  if (!rawPassword || rawPassword === 'YOUR_PASSWORD' || rawPassword === '<db_password>') {
    return uri
  }

  let decodedOrRaw = rawPassword
  try {
    // Avoid double-encoding if user already percent-encoded characters like %40
    if (/%[0-9A-Fa-f]{2}/.test(rawPassword)) {
      decodedOrRaw = decodeURIComponent(rawPassword)
    }
  } catch {
    decodedOrRaw = rawPassword
  }

  return `${scheme}${encodeURIComponent(username)}:${encodeURIComponent(decodedOrRaw)}@${host}${pathAndQuery}`
}

function isPlaceholderSecret(val) {
  if (!val) return true
  const lower = val.toLowerCase()
  return (
    lower.includes('replace_with_') ||
    lower.includes('changeme') ||
    lower === 'your_secret' ||
    lower === 'secret'
  )
}

function assertRequiredSecrets(config = env) {
  const minLen = config.nodeEnv === 'test' ? 16 : 32
  if (isPlaceholderSecret(config.jwtSecret) || config.jwtSecret.length < minLen) {
    throw new Error(`JWT_SECRET must be configured and at least ${minLen} characters long.`)
  }
  if (isPlaceholderSecret(config.resetTokenSecret) || config.resetTokenSecret.length < minLen) {
    throw new Error(`RESET_TOKEN_SECRET must be configured separately and at least ${minLen} characters long.`)
  }
  if (config.resetTokenSecret === config.jwtSecret) {
    throw new Error('RESET_TOKEN_SECRET must be distinct from JWT_SECRET.')
  }
}

const rawMongoFromProcess = (process.env.MONGODB_URI || '').trim()
const rawMongoFromFile = readRawEnvLine(envPath, 'MONGODB_URI')
const effectiveMongoUri =
  rawMongoFromProcess && rawMongoFromProcess.includes('@') ? rawMongoFromProcess : rawMongoFromFile || rawMongoFromProcess

function parseTrustProxy(raw) {
  const val = String(raw || '').trim().toLowerCase()
  if (!val || val === 'false' || val === '0' || val === 'off') return false
  if (val === 'true') return true
  if (/^\d+$/.test(val)) return Number(val)
  if (['loopback', 'linklocal', 'uniquelocal'].includes(val)) return val
  return false
}

const allowedOrigins = parseOrigins(process.env.CORS_ALLOWED_ORIGINS)
const defaultPort = Number(process.env.PORT || 5000)
const defaultFrontendLogin = `${allowedOrigins[0] || 'http://localhost:3000'}/login`

const env = {
  port: defaultPort,
  nodeEnv: process.env.NODE_ENV || 'development',
  trustProxy: parseTrustProxy(process.env.TRUST_PROXY),
  mongodbUri: normalizeMongoUri(effectiveMongoUri),
  dbName: 'ghoomi_db',
  jwtSecret: (process.env.JWT_SECRET || '').trim(),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  resetTokenSecret: (process.env.RESET_TOKEN_SECRET || '').trim(),
  corsAllowedOrigins: allowedOrigins,
  cookieSecure: process.env.COOKIE_SECURE === 'true' || process.env.NODE_ENV === 'production',
  smtp: {
    host: (process.env.SMTP_HOST || '').trim(),
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    user: (process.env.SMTP_USER || '').trim(),
    pass: (process.env.SMTP_PASS || '').trim(),
    from: (process.env.SMTP_FROM || 'no-reply@ghoomi.example').trim(),
  },
  googleOAuth: {
    clientId: (process.env.GOOGLE_CLIENT_ID || '').trim(),
    clientSecret: (process.env.GOOGLE_CLIENT_SECRET || '').trim(),
    redirectUri:
      (process.env.GOOGLE_OAUTH_REDIRECT_URI || '').trim() ||
      `http://localhost:${defaultPort}/api/v1/auth/oauth/google/callback`,
    frontendRedirectUri: (process.env.OAUTH2_FRONTEND_REDIRECT_URI || '').trim() || defaultFrontendLogin,
  },
  googleOAuthAuthorizationUrl: (process.env.GOOGLE_OAUTH_AUTHORIZATION_URL || '').trim(),
  sms: {
    provider: (process.env.SMS_PROVIDER || 'msg91').trim().toLowerCase(),
    msg91AuthKey: (process.env.MSG91_AUTH_KEY || '').trim(),
    msg91TemplateId: (process.env.MSG91_TEMPLATE_ID || '').trim(),
    msg91SenderId: (process.env.MSG91_SENDER_ID || 'GHOOMI').trim(),
    msg91ApiBaseUrl: (process.env.MSG91_API_BASE_URL || 'https://control.msg91.com/api/v5/otp').trim(),
  },
  // Disabled by default until SMS OTP provider credentials and verification flow are ready.
  mobileLoginEnabled: process.env.MOBILE_LOGIN_ENABLED === 'true',
  syncIndexesOnBoot:
    String(process.env.SYNC_INDEXES_ON_BOOT || 'false').trim().toLowerCase() === 'true',
  normalizeMongoUri,
  assertRequiredSecrets,
}

module.exports = env
