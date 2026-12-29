// Shared by the app and by scripts/validate-content.mjs, which imports this file
// in plain Node. Keep imports type-only and syntax erasable (no enums etc.).
import type { Block, Entry } from '../types.ts'

type Raw = Record<string, unknown>
type Report = (message: string) => void

const KEBAB_CASE = /^[a-z0-9]+(-[a-z0-9]+)*$/
const ENTRY_KEYS = ['id', 'title', 'summary', 'tags', 'updated', 'blocks']

function describe(value: unknown): string {
  if (value === null) return 'null'
  if (Array.isArray(value)) return 'array'
  return typeof value
}

function isObject(value: unknown): value is Raw {
  return describe(value) === 'object'
}

function expected(field: string, what: string, value: unknown): string {
  return value === undefined ? `${field} is missing` : `${field} must be ${what}, got ${describe(value)}`
}

function checkString(value: unknown, field: string, report: Report) {
  if (typeof value !== 'string') report(expected(field, 'a string', value))
}

function checkStringArray(value: unknown, field: string, report: Report) {
  if (!Array.isArray(value)) return report(expected(field, 'an array', value))
  value.forEach((item, i) => checkString(item, `${field}[${i}]`, report))
}

// Typed by Block['type'], so adding a block type is a compile error until it has a rule.
const BLOCK_CHECKS: Record<Block['type'], (block: Raw, at: string, report: Report) => void> = {
  notes: (b, at, report) => checkString(b.text, `${at}.text`, report),
  bullets: (b, at, report) => checkStringArray(b.items, `${at}.items`, report),
  numbered: (b, at, report) => checkStringArray(b.items, `${at}.items`, report),
  callout: (b, at, report) => {
    if (b.tone !== 'tip' && b.tone !== 'warning') {
      report(`${at}.tone must be "tip" or "warning", got ${JSON.stringify(b.tone) ?? 'nothing'}`)
    }
    checkString(b.text, `${at}.text`, report)
  },
  quote: (b, at, report) => {
    checkString(b.text, `${at}.text`, report)
    if (b.source !== undefined) checkString(b.source, `${at}.source`, report)
  },
}

function checkBlock(block: unknown, at: string, report: Report) {
  if (!isObject(block)) return report(expected(at, 'an object', block))
  const { type } = block
  if (typeof type !== 'string') return report(expected(`${at}.type`, 'a string', type))
  if (!Object.hasOwn(BLOCK_CHECKS, type)) return report(`${at}.type is unknown: "${type}"`)
  BLOCK_CHECKS[type as Block['type']](block, at, report)
}

function isRealDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return false
  const [, year, month, day] = match.map(Number)
  // Date rolls 2026-02-30 over into March, so a real date survives the round trip.
  return new Date(Date.UTC(year, month - 1, day)).toISOString().startsWith(value)
}

function checkEntry(entry: unknown, seenIds: Set<string>, report: Report) {
  if (!isObject(entry)) return report(expected('entry', 'an object', entry))

  for (const key of Object.keys(entry)) {
    if (!ENTRY_KEYS.includes(key)) report(`unknown key "${key}"`)
  }

  const { id, title, summary, tags, updated, blocks } = entry

  if (typeof id !== 'string') report(expected('id', 'a string', id))
  else if (!KEBAB_CASE.test(id)) report(`id must be non-empty kebab-case, got "${id}"`)
  else if (seenIds.has(id)) report(`id "${id}" is already used by an earlier entry`)

  checkString(title, 'title', report)
  checkString(summary, 'summary', report)
  checkStringArray(tags, 'tags', report)

  if (typeof updated !== 'string') report(expected('updated', 'a string', updated))
  else if (!isRealDate(updated)) report(`updated must be a real date as YYYY-MM-DD, got "${updated}"`)

  if (!Array.isArray(blocks)) report(expected('blocks', 'an array', blocks))
  else if (blocks.length === 0) report('blocks must not be empty')
  else blocks.forEach((block, i) => checkBlock(block, `blocks[${i}]`, report))
}

/** Splits data into the entries that pass and a message for every problem found. */
export function checkEntries(data: unknown, source: string): { entries: Entry[]; errors: string[] } {
  const entries: Entry[] = []
  const errors: string[] = []

  if (!Array.isArray(data)) {
    errors.push(`${source}: top level must be an array, got ${describe(data)}`)
    return { entries, errors }
  }

  const seenIds = new Set<string>()

  data.forEach((entry: unknown, index) => {
    const id = isObject(entry) && typeof entry.id === 'string' && entry.id ? ` (${entry.id})` : ''
    const before = errors.length
    checkEntry(entry, seenIds, (message) => errors.push(`${source}[${index}]${id}: ${message}`))

    if (errors.length === before) {
      entries.push(entry as Entry)
      seenIds.add((entry as Entry).id)
    }
  })

  return { entries, errors }
}

/** Throws in development. In production, logs and drops only the invalid entries. */
export function validateEntries(data: unknown, source: string): Entry[] {
  const { entries, errors } = checkEntries(data, source)

  if (errors.length > 0) {
    // import.meta.env is undefined outside Vite, where throwing is also right.
    if (!import.meta.env?.PROD) throw new Error(`Invalid content:\n${errors.join('\n')}`)
    errors.forEach((message) => console.error(message))
  }

  return entries
}
