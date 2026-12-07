const mongoose = require('mongoose')
const env = require('./env')

let lastConnectionError = null

function isPlaceholderUri(uri) {
  return !uri || uri.includes('YOUR_PASSWORD') || uri.includes('<db_password>')
}

async function inspectUserDuplicates() {
  const User = require('../models/User')
  const [duplicateEmails, duplicatePhones, duplicateUsernames] = await Promise.all([
    User.aggregate([
      { $group: { _id: '$email', count: { $sum: 1 } } },
      { $match: { _id: { $ne: null }, count: { $gt: 1 } } },
    ]),
    User.aggregate([
      { $group: { _id: '$phone', count: { $sum: 1 } } },
      { $match: { _id: { $ne: null }, count: { $gt: 1 } } },
    ]),
    User.aggregate([
      { $match: { username: { $type: 'string' } } },
      { $group: { _id: { $toLower: '$username' }, count: { $sum: 1 } } },
      { $match: { count: { $gt: 1 } } },
    ]),
  ])

  return {
    duplicateEmails,
    duplicatePhones,
    duplicateUsernames,
    hasDuplicates:
      duplicateEmails.length > 0 || duplicatePhones.length > 0 || duplicateUsernames.length > 0,
  }
}

async function syncAllIndexesSafely() {
  const User = require('../models/User')
  const Booking = require('../models/Booking')
  const Package = require('../models/Package')
  const Payment = require('../models/Payment')
  const Review = require('../models/Review')
  const ContactMessage = require('../models/ContactMessage')
  const Notification = require('../models/Notification')

  const duplicates = await inspectUserDuplicates()
  if (duplicates.hasDuplicates) {
    console.error('[MongoDB] Duplicate user records detected before indexing; refusing to auto-delete records:', {
      duplicateEmails: duplicates.duplicateEmails.map((d) => ({ email: d._id, count: d.count })),
      duplicatePhones: duplicates.duplicatePhones.map((d) => ({ phone: d._id, count: d.count })),
      duplicateUsernames: duplicates.duplicateUsernames.map((d) => ({ username: d._id, count: d.count })),
    })
  } else {
    await User.syncIndexes()
  }

  await Promise.all([
    Booking.syncIndexes(),
    Package.syncIndexes(),
    Payment.syncIndexes(),
    Review.syncIndexes(),
    ContactMessage.syncIndexes(),
    Notification.syncIndexes(),
  ])
}

async function connectToDatabase(uriOverride) {
  const uri = (uriOverride || env.mongodbUri || '').trim()

  if (isPlaceholderUri(uri)) {
    lastConnectionError = 'MONGODB_URI is missing or still uses the YOUR_PASSWORD placeholder in backend-node/.env'
    console.warn(`[MongoDB] ${lastConnectionError}`)
    return { connected: false, error: lastConnectionError }
  }

  try {
    await mongoose.connect(uri, {
      dbName: env.dbName,
      autoIndex: false,
      serverSelectionTimeoutMS: 8000,
    })

    lastConnectionError = null
    console.log(`[MongoDB] Connected to database "${mongoose.connection.name}"`)
    await syncAllIndexesSafely()
    return { connected: true, dbName: mongoose.connection.name }
  } catch (err) {
    lastConnectionError = err && err.message ? err.message : 'Unable to connect to MongoDB'
    console.error('[MongoDB] Connection failed:', lastConnectionError)
    return { connected: false, error: lastConnectionError }
  }
}

function getDatabaseStatus() {
  const readyState = mongoose.connection.readyState
  const states = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  }
  return {
    connected: readyState === 1,
    state: states[readyState] || 'unknown',
    dbName: mongoose.connection.name || env.dbName,
    lastError: lastConnectionError,
  }
}

module.exports = {
  connectToDatabase,
  getDatabaseStatus,
  inspectUserDuplicates,
  syncAllIndexesSafely,
}
