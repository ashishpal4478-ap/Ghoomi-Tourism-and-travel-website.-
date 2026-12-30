const express = require('express')
const cors = require('cors')
const helmet = require('helmet')
const cookieParser = require('cookie-parser')

const env = require('./config/env')
const { apiLimiter, adminLimiter } = require('./middleware/rateLimiters')
const { csrfAndOriginGuard } = require('./middleware/csrf')
const { requestIdMiddleware } = require('./middleware/requestId')
const { errorHandler } = require('./middleware/errorHandler')

const healthRoutes = require('./routes/healthRoutes')
const authRoutes = require('./routes/authRoutes')
const userRoutes = require('./routes/userRoutes')
const bookingRoutes = require('./routes/bookingRoutes')
const contactRoutes = require('./routes/contactRoutes')
const reviewRoutes = require('./routes/reviewRoutes')
const packageRoutes = require('./routes/packageRoutes')
const notificationRoutes = require('./routes/notificationRoutes')
const paymentRoutes = require('./routes/paymentRoutes')
const catalogRoutes = require('./routes/catalogRoutes')
const tripRoutes = require('./routes/tripRoutes')
const { router: safetyRoutes } = require('./routes/safetyRoutes')
const adminRoutes = require('./routes/adminRoutes')
const { router: providerRoutes } = require('./routes/providerRoutes')
const wishlistRoutes = require('./routes/wishlistRoutes')

function createApp() {
  const app = express()

  app.disable('x-powered-by')
  app.set('trust proxy', env.trustProxy)
  app.use(requestIdMiddleware)
  app.use(helmet())
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true)
        if (env.corsAllowedOrigins.includes(origin)) return callback(null, true)
        return callback(new Error('CORS_ORIGIN_BLOCKED'))
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: [
        'Content-Type',
        'Authorization',
        'X-Requested-With',
        'Accept',
        'Origin',
        'X-XSRF-TOKEN',
        'X-Request-Id',
      ],
      exposedHeaders: ['XSRF-TOKEN', 'X-Request-Id'],
    })
  )
  app.use(express.json({ limit: '256kb' }))
  app.use(cookieParser())
  app.use('/api/v1', csrfAndOriginGuard)
  app.use('/api/v1', apiLimiter)

  app.get('/', (_req, res) => {
    res.status(200).json({
      success: true,
      service: 'ghoomi-backend-node',
      apiBase: '/api/v1',
      healthUrl: '/api/v1/health',
      message: 'Ghoomi API server is running. Use /api/v1 endpoints.',
    })
  })

  app.get('/api/v1', (_req, res) => {
    res.status(200).json({
      success: true,
      message: 'Ghoomi API v1 base endpoint.',
      endpoints: {
        health: '/api/v1/health',
        auth: '/api/v1/auth',
        users: '/api/v1/users',
        bookings: '/api/v1/bookings',
        contact: '/api/v1/contact',
        reviews: '/api/v1/reviews',
        packages: '/api/v1/packages',
        notifications: '/api/v1/notifications',
        payments: '/api/v1/payments',
        trips: '/api/v1/trips',
        safety: '/api/v1/safety',
        providers: '/api/v1/providers',
        destinations: '/api/v1/destinations',
        places: '/api/v1/places',
        wishlist: '/api/v1/wishlist',
        admin: '/api/v1/admin',
      },
    })
  })

  app.use('/api/v1/health', healthRoutes)
  app.use('/api/v1/auth', authRoutes)
  app.use('/api/v1/users', userRoutes)
  app.use('/api/v1/bookings', bookingRoutes)
  app.use('/api/v1/contact', contactRoutes)
  app.use('/api/v1/reviews', reviewRoutes)
  app.use('/api/v1/packages', packageRoutes)
  app.use('/api/v1/notifications', notificationRoutes)
  app.use('/api/v1/payments', paymentRoutes)
  app.use('/api/v1/trips', tripRoutes)
  app.use('/api/v1/safety', safetyRoutes)
  app.use('/api/v1/admin', adminLimiter, adminRoutes)
  app.use('/api/v1/providers', providerRoutes)
  app.use('/api/v1/wishlist', wishlistRoutes)
  app.use('/api/v1', catalogRoutes)

  app.use((_req, res) => {
    res.status(404).json({
      success: false,
      message: 'API route not found.',
    })
  })

  app.use(errorHandler)

  return app
}

module.exports = { createApp }
