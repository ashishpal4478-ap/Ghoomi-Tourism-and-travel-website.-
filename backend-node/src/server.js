const env = require('./config/env')
const { connectToDatabase } = require('./config/db')
const { createApp } = require('./app')

async function start() {
  env.assertRequiredSecrets()
  await connectToDatabase()

  const app = createApp()
  app.listen(env.port, () => {
    console.log(`[GHOOMI] Node.js backend listening on http://localhost:${env.port}`)
  })
}

start().catch((err) => {
  console.error('[GHOOMI] Fatal startup error:', err.message)
  process.exit(1)
})
