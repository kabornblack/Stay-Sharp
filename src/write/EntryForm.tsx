import { useEffect, useState } from 'react'
import { api, ApiError, wakeServer, type EntryFile, type Scope, type WriteResult } from '../api'
import EntryCard from '../components/EntryCard'
import type { Entry } from '../types'
import BlockBuilder from './BlockBuilder'
import { clean, clearDraft, problems, readDraft, same, slugify, startFrom, today, writeDraft } from './draft'
import TagInput from './TagInput'

const SUMMARY_GUIDE = 90

type Props = {
  scope: Scope
  data: EntryFile
  /** The entry id being edited, or "new". */
  draftKey: string
  /** The entry as GitHub holds it, or null if it is new or has since been deleted. */
  saved: Entry | null
  onSaved: (entry: Entry, result: WriteResult) => void
  onReload: () => void
  onDiscard: () => void
  onLoggedOut: () => void
}

export default function EntryForm({ scope, data, draftKey: key, saved, onSaved, onReload, onDiscard, onLoggedOut }: Props) {
  const isNew = key === 'new'
  const [initial] = useState(() => {
    let draft = readDraft(scope, key)
    // A save whose answer got lost leaves a draft that GitHub already has.
    if (draft && data.entries.some((other) => same(other, clean(draft!.entry)))) {
      clearDraft(scope, key)
      draft = null
    }
    // What the draft was written against may no longer be what GitHub holds.
    const conflict = draft !== null && !isNew && !same(draft.base, saved)
    return {
      entry: draft?.entry ?? startFrom(saved),
      base: draft ? draft.base : saved,
      restored: draft !== null,
      conflict,
    }
  })
  const [entry, setEntry] = useState(initial.entry)
  const [base, setBase] = useState(initial.base)
  const [conflict, setConflict] = useState(initial.conflict)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)
  const [stored, setStored] = useState(true)

  const file = `${scope === 'public' ? 'entries' : 'private'}.json`
  const candidate = clean(entry)
  const others = data.entries.filter((other) => other !== saved)
  const invalid = problems(candidate, others, file)

  useEffect(() => {
    if (same(entry, startFrom(base))) clearDraft(scope, key)
    else setStored(writeDraft(scope, key, { entry, base }))
  }, [scope, key, entry, base])

  const change = (patch: Partial<Entry>) => {
    setEntry((current) => ({ ...current, ...patch }))
    setError(null)
  }

  function changeTitle(title: string) {
    // The id follows the title until it is edited by hand, and never once saved.
    const follows = isNew && entry.id === slugify(entry.title)
    change(follows ? { title, id: slugify(title) } : { title })
  }

  async function save(event: React.FormEvent) {
    event.preventDefault()
    if (invalid.length > 0 || conflict) return
    setSaving(true)
    setError(null)
    try {
      await wakeServer()
      const result = await api.save(scope, candidate, data.sha)
      clearDraft(scope, key)
      onSaved(candidate, result)
    } catch (caught) {
      const failure = caught instanceof ApiError ? caught : new ApiError(0, String(caught))
      if (failure.status === 401) return onLoggedOut()
      setError(failure)
      setSaving(false)
    }
  }

  return (
    <div className="panes">
      <form className="entry-form" onSubmit={save} noValidate>
        <h2>{isNew ? 'New entry' : 'Edit entry'}</h2>

        {initial.restored && (
          <div className="notice" role="status">
            <p>Restored an unsaved draft.</p>
            <button
              type="button"
              onClick={() => {
                clearDraft(scope, key)
                onDiscard()
              }}
            >
              Discard draft
            </button>
          </div>
        )}
        {conflict && (
          <div className="notice notice-warning" role="alert">
            <p>
              {saved
                ? 'This entry changed on GitHub after you started the draft. Discard the draft to see the latest version, or keep yours and replace that version when you save.'
                : 'This entry was deleted on GitHub. Discard the draft, or keep it and saving will create the entry again.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setBase(saved)
                setConflict(false)
              }}
            >
              Keep my draft
            </button>
          </div>
        )}

        <fieldset className="fields" disabled={saving}>
          <label className="field">
            Title
            <input value={entry.title} onChange={(e) => changeTitle(e.target.value)} />
          </label>

          <label className="field">
            Id
            <input
              value={entry.id}
              readOnly={!isNew}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              onChange={(e) => change({ id: e.target.value })}
            />
            <small>
              {!isNew
                ? `This is the permanent link (#/e/${key}), so it cannot change.`
                : 'Becomes the permanent link once saved.'}
            </small>
          </label>

          <label className="field">
            Summary
            <input value={entry.summary} onChange={(e) => change({ summary: e.target.value })} />
            <small className={entry.summary.length > SUMMARY_GUIDE ? 'over' : undefined}>
              {entry.summary.length} characters
              {entry.summary.length > SUMMARY_GUIDE && `, aim for ${SUMMARY_GUIDE} or fewer`}
            </small>
          </label>

          <TagInput tags={entry.tags} onChange={(tags) => change({ tags })} />

          <label className="field">
            Updated
            <input type="date" value={entry.updated} onChange={(e) => change({ updated: e.target.value || today() })} />
          </label>

          <BlockBuilder blocks={entry.blocks} onChange={(blocks) => change({ blocks })} />
        </fieldset>

        <div className="save-bar">
          {invalid.length > 0 && (
            <ul className="problems" aria-label="Fix before saving">
              {invalid.map((message) => (
                <li key={message}>{message}</li>
              ))}
            </ul>
          )}
          {!stored && <p className="problems">This browser is not storing the draft. Keep this page open.</p>}
          {error && <SaveError error={error} onReload={onReload} />}
          <button type="submit" className="primary" disabled={saving || conflict || invalid.length > 0}>
            {saving ? 'Saving… (up to a minute if the server is waking)' : 'Save'}
          </button>
        </div>
      </form>

      <section className="preview" aria-label="Preview">
        <h2>Preview</h2>
        <EntryCard key={key} entry={candidate} idPrefix="preview-" arrival={null} defaultOpen />
      </section>
    </div>
  )
}

function SaveError({ error, onReload }: { error: ApiError; onReload: () => void }) {
  return (
    <div className="notice notice-warning" role="alert">
      {error.status === 409 ? (
        <>
          <p>This changed on GitHub. Reload to get the latest version.</p>
          <button type="button" onClick={onReload}>
            Reload
          </button>
        </>
      ) : error.status === 0 ? (
        <>
          <p>
            The save was not confirmed: the server did not answer. Your draft is kept. Reload the
            list to see whether it arrived, or try saving again.
          </p>
          <button type="button" onClick={onReload}>
            Reload
          </button>
        </>
      ) : (
        <p className="server-message">Not saved. {error.message}</p>
      )}
    </div>
  )
}
