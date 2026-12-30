/** Allows `max` requests per `windowMs` from each IP. In memory, so it resets on restart. */
export function rateLimit(max, windowMs) {
  const hits = new Map()
  let sweepAt = 0

  return (req, res, next) => {
    const now = Date.now()
    if (now >= sweepAt) {
      for (const [ip, record] of hits) if (record.resetAt <= now) hits.delete(ip)
      sweepAt = now + windowMs
    }
    let record = hits.get(req.ip)
    if (!record || record.resetAt <= now) {
      record = { count: 0, resetAt: now + windowMs }
      hits.set(req.ip, record)
    }
    record.count += 1
    if (record.count <= max) return next()
    res.set('Retry-After', String(Math.ceil((record.resetAt - now) / 1000)))
    res.status(429).json({ error: 'Too many requests. Try again later.' })
  }
}
