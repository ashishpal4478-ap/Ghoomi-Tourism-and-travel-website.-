const fs = require('fs')
const path = require('path')
const dotenv = require('dotenv')

const envPath = path.resolve(__dirname, '../../.env')
dotenv.config({ path: envPath })

function readRawEnvLine(filePath, key) {
  try {
    if (!fs.existsSync(filePath)) return ''
    const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/)
    const prefix = `${key}=`
    const line = lines.find((l) => l.startsWith(prefix))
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

const rawMongoFromProcess = (process.env.MONGODB_URI || '').trim()
const rawMongoFromFile = readRawEnvLine(envPath, 'MONGODB_URI')
const effectiveMongoUri =
  rawMongoFromProcess && rawMongoFromProcess.includes('@') ? rawMongoFromProcess : rawMongoFromFile || rawMongoFromProcess

const env = {
  port: Number(process.env.PORT || 5000),
  nodeEnv: process.env.NODE_ENV || 'development',
  mongodbUri: normalizeMongoUri(effectiveMongoUri),
  dbName: 'ghoomi_db',
  jwtSecret: (process.env.JWT_SECRET || '').trim(),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  resetTokenSecret: (process.env.RESET_TOKEN_SECRET || '').trim(),
  corsAllowedOrigins: parseOrigins(process.env.CORS_ALLOWED_ORIGINS),
  cookieSecure: process.env.COOKIE_SECURE === 'true' || process.env.NODE_ENV === 'production',
  smtp: {
    host: (process.env.SMTP_HOST || '').trim(),
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    user: (process.env.SMTP_USER || '').trim(),
    pass: (process.env.SMTP_PASS || '').trim(),
    from: (process.env.SMTP_FROM || 'no-reply@ghoomi.example').trim(),
  },
  googleOAuthAuthorizationUrl: (process.env.GOOGLE_OAUTH_AUTHORIZATION_URL || '').trim(),
  normalizeMongoUri,
}

module.exports = env
