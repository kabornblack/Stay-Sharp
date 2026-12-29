import type { Scope } from '../api'
import { checkEntries } from '../content/schema'
import type { Block, Entry } from '../types'

export function today(): string {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

export function slugify(title: string): string {
  return title
    .normalize('NFKD')
    .replace(/[\u0300-\u036f'’]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function emptyBlock(type: Block['type']): Block {
  switch (type) {
    case 'bullets':
    case 'numbered':
      return { type, items: [''] }
    case 'callout':
      return { type, tone: 'tip', text: '' }
    case 'notes':
    case 'quote':
      return { type, text: '' }
  }
}

export function blankEntry(): Entry {
  return { id: '', title: '', summary: '', tags: [], updated: today(), blocks: [emptyBlock('bullets')] }
}

/** What the form starts from: a saved entry, ready to be re-dated today. */
export function startFrom(saved: Entry | null): Entry {
  if (!saved) return blankEntry()
  // A hand-edited file may be missing arrays; the form must still open so it can be fixed.
  return { ...saved, tags: saved.tags ?? [], blocks: saved.blocks ?? [], updated: today() }
}

/** The entry as it would be saved: no blank list rows, no empty quote source. */
export function clean(entry: Entry): Entry {
  return {
    ...entry,
    title: entry.title.trim(),
    summary: entry.summary.trim(),
    blocks: entry.blocks.map((block) => {
      if (block.type === 'bullets' || block.type === 'numbered') {
        return { ...block, items: block.items.filter((item) => item.trim() !== '') }
      }
      if (block.type === 'quote') {
        const source = block.source?.trim()
        return source ? { ...block, source } : { type: 'quote', text: block.text }
      }
      return block
    }),
  }
}

/** The shared schema, plus a few "not empty yet" checks that only matter while writing. */
export function problems(candidate: Entry, others: Entry[], file: string): string[] {
  const clash = others.find((other) => other.id === candidate.id)
  const { errors } = checkEntries(clash ? [clash, candidate] : [candidate], file)

  if (!candidate.title) errors.push('Add a title.')
  if (!candidate.summary) errors.push('Add a summary.')
  candidate.blocks.forEach((block, i) => {
    const empty = 'items' in block ? block.items.length === 0 : block.text.trim() === ''
    if (empty) errors.push(`Block ${i + 1} (${block.type}) is empty.`)
  })

  return errors
}

export const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

// ---------- localStorage ----------

export type Draft = {
  entry: Entry
  /** The saved entry this draft was started from, or null for a new one. */
  base: Entry | null
  savedAt: number
}

const prefix = (scope: Scope) => `draft:${scope}:`

/** key is the entry id, or "new". */
export function readDraft(scope: Scope, key: string): Draft | null {
  try {
    const draft = JSON.parse(localStorage.getItem(prefix(scope) + key) ?? 'null')
    return Array.isArray(draft?.entry?.blocks) && Array.isArray(draft.entry.tags) ? draft : null
  } catch {
    return null
  }
}

/** Returns false if the browser refused to store it. */
export function writeDraft(scope: Scope, key: string, draft: Omit<Draft, 'savedAt'>): boolean {
  try {
    localStorage.setItem(prefix(scope) + key, JSON.stringify({ ...draft, savedAt: Date.now() }))
    return true
  } catch {
    return false
  }
}

export function clearDraft(scope: Scope, key: string) {
  try {
    localStorage.removeItem(prefix(scope) + key)
  } catch {
    // Storage is blocked, so there is no draft to remove.
  }
}

export function draftKeys(scope: Scope): string[] {
  try {
    return Object.keys(localStorage)
      .filter((key) => key.startsWith(prefix(scope)))
      .map((key) => key.slice(prefix(scope).length))
  } catch {
    return []
  }
}
