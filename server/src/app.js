import cookieParser from 'cookie-parser'
import express from 'express'
import { createAuth } from './auth.js'
import { createEntries } from './entries.js'
import { HttpError } from './errors.js'
import { createGitHub } from './github.js'
import { rateLimit } from './rate-limit.js'

export function createApp(config) {
  const app = express()
  const auth = createAuth(config)
  const entries = createEntries(config.scopes, createGitHub(config.token))

  app.disable('x-powered-by')
  app.set('trust proxy', config.trustProxyHops)

  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'X-Frame-Options': 'DENY',
      'Cache-Control': 'no-store',
    })
    next()
  })

  // Browsers send Origin on cross-origin and state-changing requests; curl does not.
  // Refusing unknown origins outright also blocks cross-site form posts.
  app.use((req, res, next) => {
    res.vary('Origin')
    const origin = req.get('origin')
    if (origin === undefined) return next()
    if (!config.allowedOrigins.includes(origin)) {
      return res.status(403).json({ error: 'Origin not allowed.' })
    }
    res.set({
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Credentials': 'true',
    })
    if (req.method !== 'OPTIONS') return next()
    res.set({
      'Access-Control-Allow-Methods': 'GET, POST, DELETE',
      'Access-Control-Allow-Headers': 'Content-Type',
    })
    res.sendStatus(204)
  })

  app.get('/api/health', (req, res) => res.json({ ok: true }))

  // For the public page: no session, and nothing in the request chooses what is read.
  app.get('/api/public/entries', rateLimit(120, 60_000), async (req, res) => {
    res.json({ entries: await entries.published() })
  })

  app.use(cookieParser())
  const json = express.json({ limit: '256kb' })

  app.post('/api/login', json, auth.login)
  app.post('/api/logout', auth.logout)
  app.get('/api/me', auth.me)

  // The session is checked before the body is read.
  app.use('/api/entries', auth.requireSession)

  app.get('/api/entries', async (req, res) => {
    res.json(await entries.list(req.query.scope))
  })

  app.post('/api/entries', json, async (req, res) => {
    const result = await entries.save(req.query.scope, req.body)
    res.status(result.created ? 201 : 200).json(result)
  })

  app.delete('/api/entries/:id', json, async (req, res) => {
    const baseSha = req.query.baseSha ?? req.body?.baseSha
    res.json(await entries.remove(req.query.scope, req.params.id, baseSha))
  })

  app.use((req, res) => res.status(404).json({ error: 'Not found.' }))

  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error)
    if (error instanceof HttpError) return res.status(error.status).json({ error: error.message })
    // Body parser errors carry the raw body (maybe a password): never log or echo them.
    if (error.type === 'entity.too.large') {
      return res.status(413).json({ error: 'Request body is too large.' })
    }
    if (error.status >= 400 && error.status < 500) {
      return res.status(error.status).json({ error: 'Bad request.' })
    }
    console.error(error.stack ?? error)
    res.status(500).json({ error: 'Internal server error.' })
  })

  return app
}
