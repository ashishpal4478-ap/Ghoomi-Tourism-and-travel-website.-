const express = require('express')
const { getDatabaseStatus } = require('../config/db')

const router = express.Router()

router.get('/', (_req, res) => {
  const db = getDatabaseStatus()
  const statusCode = db.connected ? 200 : 503
  return res.status(statusCode).json({
    success: db.connected,
    message: db.connected ? 'Ghoomi Node backend is operational' : 'Backend running, MongoDB disconnected',
    data: {
      status: db.connected ? 'UP' : 'DEGRADED',
      service: 'ghoomi-backend-node',
      database: {
        name: db.dbName,
        state: db.state,
        connected: db.connected,
      },
      timestamp: new Date().toISOString(),
    },
  })
})

module.exports = router
