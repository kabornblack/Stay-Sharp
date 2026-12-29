import { useEffect, useRef, useState } from 'react'
import type { Entry } from '../types'
import Blocks from './Blocks'

type Props = {
  entry: Entry
  /** Keeps DOM ids unique if a private entry reuses a public id. */
  idPrefix?: string
  /** Set while the URL hash points here; a new value opens and scrolls to the card. */
  arrival: number | null
  /** Start expanded. The editor preview uses this. */
  defaultOpen?: boolean
}

export default function EntryCard({ entry, idPrefix = '', arrival, defaultOpen = false }: Props) {
  const [open, setOpen] = useState(defaultOpen)
  const [handledArrival, setHandledArrival] = useState<number | null>(null)
  const card = useRef<HTMLElement>(null)
  const id = idPrefix + entry.id
  const panelId = `${id}-panel`

  // Open during render, so the panel is already in the layout when we scroll.
  if (arrival !== handledArrival) {
    setHandledArrival(arrival)
    if (arrival !== null) setOpen(true)
  }

  useEffect(() => {
    if (arrival === null) return
    const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
    card.current?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' })
  }, [arrival])

  return (
    <article className="card" id={id} ref={card}>
      <h3 className="card-heading">
        <button
          type="button"
          className="card-header"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((value) => !value)}
        >
          <span className="card-text">
            <span className="card-title">{entry.title}</span>
            <span className="card-summary">{entry.summary}</span>
          </span>
          <svg className="chevron" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
            <path d="M3 6l5 5 5-5" />
          </svg>
        </button>
      </h3>

      <div className="card-panel" id={panelId} hidden={!open}>
        <Blocks blocks={entry.blocks} />
        <p className="card-meta">
          {entry.tags.map((tag) => (
            <span className="tag" key={tag}>
              {tag}
            </span>
          ))}
          <span className="updated">
            Updated <time dateTime={entry.updated}>{entry.updated}</time>
          </span>
        </p>
      </div>
    </article>
  )
}
