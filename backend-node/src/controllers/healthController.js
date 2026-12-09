const { getDatabaseStatus, pingDatabase } = require('../config/db')

function getHealth(_req, res) {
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
}

function getLiveness(_req, res) {
  return res.status(200).json({
    success: true,
    data: {
      status: 'ALIVE',
      service: 'ghoomi-backend-node',
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    },
  })
}

async function getReadiness(_req, res) {
  const db = getDatabaseStatus()
  const reachable = db.connected ? await pingDatabase() : false
  const ready = db.connected && reachable

  return res.status(ready ? 200 : 503).json({
    success: ready,
    message: ready ? 'Service is ready to receive traffic' : 'Service dependencies are not ready',
    data: {
      status: ready ? 'READY' : 'NOT_READY',
      service: 'ghoomi-backend-node',
      database: {
        state: db.state,
        connected: db.connected,
        ping: reachable,
      },
      timestamp: new Date().toISOString(),
    },
  })
}

module.exports = { getHealth, getLiveness, getReadiness }
