// The same rules the site build uses. Node strips the types on import.
import { checkEntries } from '../../src/content/schema.ts'
import { HttpError } from './errors.js'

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
  async function mutate(file, change) {
    const current = await load(file)
    const { entries, verb, title } = change(current.entries)

    const { errors } = checkEntries(entries, file.name)
    if (errors.length > 0) throw new HttpError(400, errors.join('\n'))

    const text = `${JSON.stringify(entries, null, 2)}\n`
    if (text === current.text) return { commit: null }

    const message = `content: ${verb} "${title.replace(/\s+/g, ' ').trim()}"`
    return { commit: await github.write(file, text, current.sha, message) }
  }

  return {
    async list(scope) {
      return (await load(fileFor(scope))).entries
    },

    async save(scope, entry) {
      const file = fileFor(scope)
      if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
        throw new HttpError(400, 'The request body must be one entry object.')
      }

      let created = false
      const result = await mutate(file, (entries) => {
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

    remove(scope, id) {
      return mutate(fileFor(scope), (entries) => {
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
