import { createHmac, timingSafeEqual } from 'node:crypto'
import { verifyPassword } from './password.js'

const COOKIE = 'session'
const SESSION_MS = 7 * 24 * 60 * 60 * 1000
const WINDOW_MS = 15 * 60 * 1000
const MAX_FAILURES = 5
const COOKIE_OPTIONS = { httpOnly: true, secure: true, sameSite: 'none', path: '/' }

export function createAuth({ passwordHash, sessionSecret }) {
  const sign = (payload) => createHmac('sha256', sessionSecret).update(payload).digest('base64url')

  function createSession() {
    const payload = Buffer.from(JSON.stringify({ exp: Date.now() + SESSION_MS })).toString('base64url')
    return `${payload}.${sign(payload)}`
  }

  function hasSession(req) {
    const value = req.cookies?.[COOKIE]
    if (typeof value !== 'string') return false
    const [payload, signature = ''] = value.split('.')
    const given = Buffer.from(signature)
    const wanted = Buffer.from(sign(payload))
    if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) return false
    // The signature matched, so the payload is one this server wrote.
    return JSON.parse(Buffer.from(payload, 'base64url').toString()).exp > Date.now()
  }

  // In memory: resets when the instance sleeps or restarts.
  const attempts = new Map()

  function takeAttempt(ip) {
    const now = Date.now()
    for (const [key, record] of attempts) if (record.resetAt <= now) attempts.delete(key)
    const record = attempts.get(ip) ?? { count: 0, resetAt: now + WINDOW_MS }
    attempts.set(ip, record)
    if (record.count >= MAX_FAILURES) return Math.ceil((record.resetAt - now) / 1000)
    // Counted before the password check, so parallel guesses cannot slip past.
    record.count += 1
    return 0
  }

  return {
    async login(req, res) {
      const retryAfter = takeAttempt(req.ip)
      if (retryAfter > 0) {
        res.set('Retry-After', String(retryAfter))
        return res.status(429).json({ error: 'Too many attempts. Try again later.' })
      }

      const password = req.body?.password
      const ok =
        typeof password === 'string' && (await verifyPassword(password, passwordHash))
      if (!ok) {
        console.warn(`Failed login from ${req.ip}`)
        return res.status(401).json({ error: 'Login failed.' })
      }

      attempts.delete(req.ip)
      res.cookie(COOKIE, createSession(), { ...COOKIE_OPTIONS, maxAge: SESSION_MS })
      res.json({ authenticated: true })
    },

    logout(req, res) {
      res.clearCookie(COOKIE, COOKIE_OPTIONS)
      res.json({ authenticated: false })
    },

    me(req, res) {
      res.json({ authenticated: hasSession(req) })
    },

    requireSession(req, res, next) {
      if (hasSession(req)) return next()
      res.status(401).json({ error: 'Not logged in.' })
    },
  }
}
