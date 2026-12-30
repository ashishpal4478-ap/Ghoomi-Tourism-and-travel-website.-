const mongoose = require('mongoose')
const env = require('./env')
const { maskEmail } = require('../utils/mailer')
const { maskPhone } = require('../utils/smsProvider')
const { sanitizeLogText } = require('../utils/normalize')

let lastConnectionError = null
let listenersRegistered = false

function registerDatabaseListeners() {
  if (listenersRegistered) return
  listenersRegistered = true

  mongoose.connection.on('error', (err) => {
    lastConnectionError = err && err.message ? sanitizeLogText(err.message) : 'MongoDB connection error'
    if (env.nodeEnv !== 'test') {
      console.error('[MongoDB] Runtime connection error:', lastConnectionError)
    }
  })

  mongoose.connection.on('disconnected', () => {
    if (env.nodeEnv !== 'test') {
      console.warn('[MongoDB] Connection disconnected.')
    }
  })
}

function isPlaceholderUri(uri) {
  return !uri || uri.includes('YOUR_PASSWORD') || uri.includes('<db_password>')
}

async function inspectUserDuplicates() {
  const User = require('../models/User')
  const Booking = require('../models/Booking')
  const Package = require('../models/Package')
  const Payment = require('../models/Payment')
  const [
    duplicateEmails,
    duplicatePhones,
    duplicateUsernames,
    duplicateBookingCodes,
    duplicatePackageSlugs,
    duplicatePaymentRefs,
  ] = await Promise.all([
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
    Booking.aggregate([
      { $group: { _id: '$bookingCode', count: { $sum: 1 } } },
      { $match: { _id: { $ne: null }, count: { $gt: 1 } } },
    ]),
    Package.aggregate([
      { $group: { _id: '$slug', count: { $sum: 1 } } },
      { $match: { _id: { $ne: null }, count: { $gt: 1 } } },
    ]),
    Payment.aggregate([
      { $group: { _id: '$transactionRef', count: { $sum: 1 } } },
      { $match: { _id: { $ne: null }, count: { $gt: 1 } } },
    ]),
  ])

  return {
    duplicateEmails,
    duplicatePhones,
    duplicateUsernames,
    duplicateBookingCodes,
    duplicatePackageSlugs,
    duplicatePaymentRefs,
    hasUserDuplicates:
      duplicateEmails.length > 0 || duplicatePhones.length > 0 || duplicateUsernames.length > 0,
    hasDuplicates:
      duplicateEmails.length > 0 ||
      duplicatePhones.length > 0 ||
      duplicateUsernames.length > 0 ||
      duplicateBookingCodes.length > 0 ||
      duplicatePackageSlugs.length > 0 ||
      duplicatePaymentRefs.length > 0,
  }
}

async function syncAllIndexesSafely(extraModels = []) {
  const User = require('../models/User')
  const Booking = require('../models/Booking')
  const Package = require('../models/Package')
  const Payment = require('../models/Payment')
  const Review = require('../models/Review')
  const ContactMessage = require('../models/ContactMessage')
  const Notification = require('../models/Notification')
  const Destination = require('../models/Destination')
  const { Place } = require('../models/Place')
  const { Trip } = require('../models/Trip')
  const ItineraryDay = require('../models/ItineraryDay')
  const { ItineraryItem } = require('../models/ItineraryItem')
  const { SavedTraveller } = require('../models/SavedTraveller')
  const EmergencyContact = require('../models/EmergencyContact')
  const { TripBudgetItem } = require('../models/TripBudgetItem')
  const { SafetyResource } = require('../models/SafetyResource')
  const AuditLog = require('../models/AuditLog')
  const { Provider } = require('../models/Provider')
  const { WishlistItem } = require('../models/WishlistItem')

  const duplicates = await inspectUserDuplicates()
  if (duplicates.hasUserDuplicates) {
    console.error('[MongoDB] Duplicate user records detected before indexing; refusing to auto-delete records:', {
      duplicateEmails: duplicates.duplicateEmails.map((d) => ({ email: maskEmail(String(d._id || '')), count: d.count })),
      duplicatePhones: duplicates.duplicatePhones.map((d) => ({ phone: maskPhone(String(d._id || '')), count: d.count })),
      duplicateUsernames: duplicates.duplicateUsernames.map((d) => ({
        username: `${String(d._id || '').slice(0, 2)}***`,
        count: d.count,
      })),
    })
  } else {
    await User.syncIndexes()
  }

  const skippedModels = new Set()
  if (duplicates.duplicateBookingCodes.length > 0) skippedModels.add(Booking)
  if (duplicates.duplicatePackageSlugs.length > 0) skippedModels.add(Package)
  if (duplicates.duplicatePaymentRefs.length > 0) skippedModels.add(Payment)
  if (skippedModels.size > 0) {
    console.error('[MongoDB] Duplicate unique keys detected on non-user collections; skipping index sync for affected models.')
  }

  const syncTargets = [
    Booking,
    Package,
    Payment,
    Review,
    ContactMessage,
    Notification,
    Destination,
    Place,
    Trip,
    ItineraryDay,
    ItineraryItem,
    SavedTraveller,
    EmergencyContact,
    TripBudgetItem,
    SafetyResource,
    AuditLog,
    Provider,
    WishlistItem,
    ...extraModels,
    ...extraModels,
  ].filter((model) => model && !skippedModels.has(model))

  await Promise.all(syncTargets.map((model) => model.syncIndexes()))
}

async function connectToDatabase(uriOverride) {
  const uri = (uriOverride || env.mongodbUri || '').trim()

  if (isPlaceholderUri(uri)) {
    lastConnectionError = 'MONGODB_URI is missing or still uses the YOUR_PASSWORD placeholder in backend-node/.env'
    console.warn(`[MongoDB] ${lastConnectionError}`)
    return { connected: false, error: lastConnectionError }
  }

  registerDatabaseListeners()

  try {
    await mongoose.connect(uri, {
      dbName: env.dbName,
      autoIndex: false,
      autoCreate: false,
      maxPoolSize: 20,
      minPoolSize: 2,
      serverSelectionTimeoutMS: 8000,
      connectTimeoutMS: 8000,
      socketTimeoutMS: 30000,
      heartbeatFrequencyMS: 10000,
    })

    lastConnectionError = null
    console.log(`[MongoDB] Connected to database "${mongoose.connection.name}"`)
    if (env.syncIndexesOnBoot) {
      console.log('[MongoDB] Automatic index synchronization enabled.')
      await syncAllIndexesSafely()
    } else {
      console.log('[MongoDB] Automatic index synchronization skipped (SYNC_INDEXES_ON_BOOT=false).')
    }
    return { connected: true, dbName: mongoose.connection.name }
  } catch (err) {
    lastConnectionError = err && err.message ? sanitizeLogText(err.message) : 'Unable to connect to MongoDB'
    console.error('[MongoDB] Connection failed:', lastConnectionError)
    return { connected: false, error: lastConnectionError }
  }
}

async function pingDatabase() {
  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
    return false
  }
  try {
    await mongoose.connection.db.admin().command({ ping: 1 })
    return true
  } catch {
    return false
  }
}

async function disconnectFromDatabase() {
  if (mongoose.connection.readyState === 0) return
  await mongoose.disconnect()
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
  disconnectFromDatabase,
  pingDatabase,
  getDatabaseStatus,
  inspectUserDuplicates,
  syncAllIndexesSafely,
}
