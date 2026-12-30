import { lazy, Suspense, useEffect, useState } from 'react'
import EntryCard from './components/EntryCard'
import ThemeToggle from './components/ThemeToggle'
import publicContent from './content/entries.json'
import { validateEntries } from './content/schema'
import type { Entry } from './types'
import { useHashRoute } from './useHashRoute'
import { useLiveEntries } from './useLiveEntries'

const bakedEntries = validateEntries(publicContent, 'entries.json')
const bakedIds = new Set(bakedEntries.map((entry) => entry.id))

// Loaded only when asked for, so readers never download the editor.
const WritePage = lazy(() => import('./write/WritePage'))

// A glob matches nothing when the file is absent, so fresh clones still build.
// In production DEV is the literal `false`, so the import is removed entirely.
const privateModules = import.meta.env.DEV
  ? import.meta.glob<unknown>('./content/private.local.json', { import: 'default' })
  : {}

/** Returns null until loading has finished. */
function usePrivateEntries(): Entry[] | null {
  const [privateEntries, setPrivateEntries] = useState<Entry[] | null>(null)
  const [error, setError] = useState<unknown>(null)

  useEffect(() => {
    // The file name comes from the glob, so production never even mentions it.
    Promise.all(
      Object.entries(privateModules).map(async ([path, load]) =>
        validateEntries(await load(), path),
      ),
    )
      .then((lists) => setPrivateEntries(lists.flat()))
      .catch(setError)
  }, [])

  // Rethrow during render so a bad private file is as loud as a bad public one.
  if (error) throw error

  return privateEntries
}

export default function App() {
  const loadedPrivate = usePrivateEntries()
  const privateEntries = loadedPrivate ?? []
  const { page, entryId, visit } = useHashRoute()
  const { entries, settled, interrupted } = useLiveEntries(bakedEntries, page === 'list')

  // A linked entry that only arrives with the live list opens and scrolls to
  // itself, unless the reader has moved on in the meantime.
  const arrivalFor = (id: string) =>
    id === entryId && (bakedIds.has(id) || !interrupted || visit > 0) ? visit : null

  // Public entries win if a private one reuses an id.
  const isPublic = entries.some((entry) => entry.id === entryId)
  const isPrivate = !isPublic && privateEntries.some((entry) => entry.id === entryId)
  // Not unknown until the live list has had its chance to include it.
  const unknownId =
    entryId !== null && settled && loadedPrivate !== null && !isPublic && !isPrivate

  useEffect(() => {
    // replaceState fixes the address without adding history or firing hashchange.
    if (unknownId) history.replaceState(null, '', '#/')
  }, [unknownId, visit])

  if (page === 'write') {
    return (
      <Suspense fallback={<p className="page">Loading the editor…</p>}>
        <WritePage />
      </Suspense>
    )
  }

  return (
    <div className="page">
      <header className="page-header">
        <div className="page-title-row">
          <h1>Findings &amp; notes</h1>
          <ThemeToggle />
        </div>
        <p className="page-intro">
          Short notes on speaking clearly and shaping ideas. Open whatever is useful to you.
        </p>
      </header>

      <main>
        {entries.length === 0 ? (
          <p className="empty">There is nothing here yet.</p>
        ) : (
          <div className="card-list">
            {entries.map((entry) => (
              <EntryCard key={entry.id} entry={entry} arrival={arrivalFor(entry.id)} />
            ))}
          </div>
        )}

        {import.meta.env.DEV && privateEntries.length > 0 && (
          <section className="private-section" aria-labelledby="private-heading">
            <h2 id="private-heading">Private — dev only</h2>
            <p className="private-note">
              These entries come from a local file that is never committed or deployed.
            </p>
            <div className="card-list">
              {privateEntries.map((entry) => (
                <EntryCard
                  key={entry.id}
                  entry={entry}
                  idPrefix="private-"
                  arrival={isPrivate && entry.id === entryId ? visit : null}
                />
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  )
}
