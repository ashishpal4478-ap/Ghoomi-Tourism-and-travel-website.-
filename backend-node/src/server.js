const env = require('./config/env')
const { connectToDatabase, disconnectFromDatabase } = require('./config/db')
const { createApp } = require('./app')
const { sanitizeLogText } = require('./utils/normalize')

let activeServer = null
let shuttingDown = false

function shutdown(signal, exitCode = 0) {
  if (shuttingDown) return
  shuttingDown = true
  console.log(`[GHOOMI] Received ${signal}. Starting graceful shutdown...`)

  const forceTimer = setTimeout(() => {
    console.error('[GHOOMI] Graceful shutdown timed out after 10s. Exiting forcefully.')
    process.exit(1)
  }, 10000)
  if (typeof forceTimer.unref === 'function') forceTimer.unref()

  const finalize = async () => {
    try {
      await disconnectFromDatabase()
      console.log('[GHOOMI] MongoDB disconnected. Shutdown complete.')
    } catch (err) {
      console.error('[GHOOMI] Error during MongoDB disconnect:', sanitizeLogText(err?.message))
      exitCode = 1
    } finally {
      clearTimeout(forceTimer)
      process.exit(exitCode)
    }
  }

  if (activeServer) {
    activeServer.close(() => {
      void finalize()
    })
  } else {
    void finalize()
  }
}

async function start() {
  env.assertRequiredSecrets()
  await connectToDatabase()

  const app = createApp()
  activeServer = app.listen(env.port, () => {
    console.log(`[GHOOMI] Node.js backend listening on http://localhost:${env.port}`)
  })

  // Guard against Slowloris and ensure proper upstream proxy keep-alive alignment.
  activeServer.requestTimeout = 30000
  activeServer.headersTimeout = 35000
  activeServer.keepAliveTimeout = 65000
}

process.on('SIGTERM', () => shutdown('SIGTERM', 0))
process.on('SIGINT', () => shutdown('SIGINT', 0))
process.on('unhandledRejection', (reason) => {
  console.error('[GHOOMI] Unhandled Promise Rejection:', sanitizeLogText(reason?.message || String(reason)))
})
process.on('uncaughtException', (err) => {
  console.error('[GHOOMI] Uncaught Exception:', sanitizeLogText(err?.message))
  shutdown('uncaughtException', 1)
})

start().catch((err) => {
  console.error('[GHOOMI] Fatal startup error:', sanitizeLogText(err?.message))
  process.exit(1)
})
