// The same rules the site build uses. Node strips the types on import.
import { checkEntries } from '../../src/content/schema.ts'
import { CHANGED, HttpError } from './errors.js'

const PUBLIC_CACHE_MS = 30_000

export function createEntries(scopes, github) {
  function fileFor(scope) {
    if (scope !== 'public' && scope !== 'private') {
      throw new HttpError(400, 'scope must be "public" or "private".')
    }
    if (!scopes[scope]) {
      throw new HttpError(503, 'Private entries are not configured (PRIVATE_REPO is unset).')
    }
    return scopes[scope]
  }

  async function load(file) {
    const { text, sha } = await github.read(file)
    let entries
    try {
      entries = JSON.parse(text)
    } catch {
      throw new HttpError(502, `${file.name} on GitHub is not valid JSON. Fix it there first.`)
    }
    if (!Array.isArray(entries)) {
      throw new HttpError(502, `${file.name} on GitHub is not an array. Fix it there first.`)
    }
    return { entries, text, sha }
  }

  /** Read, change in memory, validate everything, then write with the sha that was read. */
  async function mutate(file, baseSha, change) {
    if (typeof baseSha !== 'string' || baseSha === '') {
      throw new HttpError(400, 'baseSha is required: send the sha returned by GET /api/entries.')
    }
    const current = await load(file)
    // The caller edited an older copy. Refuse rather than overwrite what they have not seen.
    if (baseSha !== current.sha) throw new HttpError(409, CHANGED)
    const { entries, verb, title } = change(current.entries)

    const { errors } = checkEntries(entries, file.name)
    if (errors.length > 0) throw new HttpError(400, errors.join('\n'))

    const text = `${JSON.stringify(entries, null, 2)}\n`
    if (text === current.text) return { commit: null, sha: current.sha }

    const message = `content: ${verb} "${title.replace(/\s+/g, ' ').trim()}"`
    return github.write(file, text, current.sha, message)
  }

  // The unauthenticated read. Holding the promise, not the value, means a burst
  // of visitors shares one GitHub call. A failure is held just as long.
  let cache = null

  /** The entries the site build would keep: invalid ones are logged and dropped. */
  async function readPublished() {
    const { entries } = await load(scopes.public)
    const result = checkEntries(entries, scopes.public.name)
    result.errors.forEach((message) => console.error(message))
    return result.entries
  }

  /** A public write makes the cache stale at once, even if its outcome is unknown. */
  async function write(file, baseSha, change) {
    try {
      return await mutate(file, baseSha, change)
    } finally {
      if (file === scopes.public) cache = null
    }
  }

  return {
    // Takes no arguments on purpose: there is no way to ask it for another scope.
    published() {
      if (!cache || Date.now() >= cache.expires) {
        cache = { expires: Date.now() + PUBLIC_CACHE_MS, entries: readPublished() }
      }
      return cache.entries
    },

    async list(scope) {
      const { entries, sha } = await load(fileFor(scope))
      return { entries, sha }
    },

    async save(scope, body) {
      const file = fileFor(scope)
      const entry = body?.entry
      if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
        throw new HttpError(400, 'The request body must be { "entry": {...}, "baseSha": "..." }.')
      }

      let created = false
      const result = await write(file, body.baseSha, (entries) => {
        const index = entries.findIndex((existing) => existing?.id === entry.id)
        created = index === -1
        return {
          // New entries go to the front, so the newest appears first.
          entries: created ? [entry, ...entries] : entries.with(index, entry),
          verb: created ? 'add' : 'update',
          title: String(entry.title ?? entry.id),
        }
      })
      return { created, ...result }
    },

    remove(scope, id, baseSha) {
      return write(fileFor(scope), baseSha, (entries) => {
        const found = entries.find((entry) => entry?.id === id)
        if (!found) throw new HttpError(404, 'No entry with that id.')
        return {
          entries: entries.filter((entry) => entry !== found),
          verb: 'remove',
          title: String(found.title ?? id),
        }
      })
    },
  }
}
