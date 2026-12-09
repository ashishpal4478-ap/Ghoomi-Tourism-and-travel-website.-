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
