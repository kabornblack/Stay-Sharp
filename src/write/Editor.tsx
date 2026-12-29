import { useCallback, useEffect, useState } from 'react'
import { api, ApiError, wakeServer, type EntryFile, type Scope, type WriteResult } from '../api'
import type { Entry } from '../types'
import { clearDraft, draftKeys, readDraft } from './draft'
import EntryForm from './EntryForm'

/** Reopen whichever draft was touched last, so a reload lands where you were. */
function latestDraft(scope: Scope): string | null {
  const [newest] = draftKeys(scope).sort(
    (a, b) => (readDraft(scope, b)?.savedAt ?? 0) - (readDraft(scope, a)?.savedAt ?? 0),
  )
  return newest === undefined || newest === 'new' ? null : newest
}

export default function Editor({ scope, onLoggedOut }: { scope: Scope; onLoggedOut: () => void }) {
  const [data, setData] = useState<EntryFile | null>(null)
  const [selected, setSelected] = useState(() => latestDraft(scope))
  const [version, setVersion] = useState(0) // bumping it rebuilds the form
  const [confirming, setConfirming] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null)

  const fail = useCallback(
    (error: unknown) => {
      const failure = error instanceof ApiError ? error : new ApiError(0, String(error))
      if (failure.status === 401) return onLoggedOut()
      setStatus({ tone: 'bad', text: failure.message })
    },
    [onLoggedOut],
  )

  const load = useCallback(async () => {
    try {
      await wakeServer()
      setData(await api.list(scope))
      setVersion((v) => v + 1)
    } catch (error) {
      fail(error)
    }
  }, [scope, fail])

  useEffect(() => {
    void load()
  }, [load])

  function open(id: string | null) {
    setSelected(id)
    setVersion((v) => v + 1)
    setConfirming(null)
    setStatus(null)
  }

  function reload() {
    setStatus(null)
    void load()
  }

  function saved(entry: Entry, result: WriteResult) {
    if (!data) return
    const exists = data.entries.some((e) => e.id === entry.id)
    const entries = exists ? data.entries.map((e) => (e.id === entry.id ? entry : e)) : [entry, ...data.entries]
    open(entry.id)
    setStatus({ tone: 'ok', text: result.commit ? `Saved “${entry.title}”.` : 'Nothing had changed.' })
    // The server only writes on top of the sha we sent, so this is exactly the new file.
    // Re-reading here could move the sha past changes the open form has never seen.
    setData({ entries, sha: result.sha })
  }

  async function remove(entry: Entry) {
    if (!data) return
    setBusy(true)
    setStatus(null)
    try {
      await wakeServer()
      const result = await api.remove(scope, entry.id, data.sha)
      clearDraft(scope, entry.id)
      if (selected === entry.id) open(null)
      setStatus({ tone: 'ok', text: `Deleted “${entry.title}”.` })
      setData({ entries: data.entries.filter((e) => e.id !== entry.id), sha: result.sha })
    } catch (error) {
      if (error instanceof ApiError && error.status === 0) {
        setStatus({ tone: 'bad', text: 'The delete was not confirmed. Reload to check.' })
      } else fail(error)
    } finally {
      setBusy(false)
      setConfirming(null)
    }
  }

  const statusBox = status && (
    <div className={status.tone === 'ok' ? 'notice' : 'notice notice-warning'} role="status">
      <p>{status.text}</p>
      {status.tone === 'bad' && (
        <button type="button" onClick={reload}>
          Reload
        </button>
      )}
    </div>
  )

  if (!data) return statusBox || <p role="status">Loading entries…</p>

  const current = data.entries.find((e) => e.id === selected) ?? null
  const drafts = draftKeys(scope)

  return (
    <>
      {statusBox}

      <details className="entry-list" open={!current}>
        <summary>All entries ({data.entries.length})</summary>
        <button type="button" onClick={() => open(null)}>
          + New entry{drafts.includes('new') && ' (unsaved draft)'}
        </button>
        <ul>
          {data.entries.map((entry) => (
            <li key={entry.id} aria-current={entry.id === selected || undefined}>
              <button type="button" className="entry-open" onClick={() => open(entry.id)}>
                <strong>{entry.title}</strong>
                <span>{entry.summary}</span>
                {drafts.includes(entry.id) && <em>Unsaved draft</em>}
              </button>
              {confirming === entry.id ? (
                <div className="confirm">
                  <span>Delete “{entry.title}”?</span>
                  <button type="button" className="danger" disabled={busy} onClick={() => remove(entry)}>
                    {busy ? 'Deleting…' : 'Yes, delete'}
                  </button>
                  <button type="button" disabled={busy} onClick={() => setConfirming(null)}>
                    Cancel
                  </button>
                </div>
              ) : (
                <button type="button" onClick={() => setConfirming(entry.id)}>
                  Delete
                </button>
              )}
            </li>
          ))}
        </ul>
      </details>

      <EntryForm
        key={version}
        scope={scope}
        data={data}
        draftKey={selected ?? 'new'}
        saved={current}
        onSaved={saved}
        onReload={reload}
        onDiscard={() => open(selected)}
        onLoggedOut={onLoggedOut}
      />
    </>
  )
}
