import { createApp } from './app.js'
import { loadConfig } from './config.js'

let config
try {
  config = loadConfig()
} catch (error) {
  console.error(error.message)
  process.exit(1)
}

createApp(config).listen(config.port, '0.0.0.0', (error) => {
  if (error) throw error
  console.log(`Listening on port ${config.port}`)
  if (!config.passwordHash) console.warn('ADMIN_PASSWORD_HASH is not set: every login will fail.')
  if (!config.scopes.private) console.log('PRIVATE_REPO is not set: private scope is disabled.')
})
