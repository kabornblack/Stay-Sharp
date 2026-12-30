import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { api, apiConfigured, CHANGES_CHANNEL } from './api'
import { checkEntries } from './content/schema'
import { holdPosition } from './holdPosition'
import type { Entry } from './types'

const TIMEOUT_MS = 10_000

// The server caches for this long, so asking sooner would mostly repeat the answer.
const CACHE_WINDOW_MS = 30_000

let inFlight: Promise<Entry[] | null> | null = null
let startedAt = -Infinity
let changedAt = -Infinity

// An editor tab in this browser saved or deleted: do not wait out the window.
if (apiConfigured) {
  new BroadcastChannel(CHANGES_CHANNEL).onmessage = () => (changedAt = Date.now())
}

/**
 * Joins the request in flight, or starts one. Returns null when the last one is
 * recent enough. A result of null means "keep what is on screen".
 */
function refresh(): Promise<Entry[] | null> | null {
  if (inFlight) return inFlight
  if (Date.now() - startedAt < CACHE_WINDOW_MS && changedAt < startedAt) return null
  startedAt = Date.now()
  inFlight = api
    .publicEntries(TIMEOUT_MS)
    .then((data) => {
      const { entries, errors } = checkEntries(data.entries, 'live entries')
      if (errors.length === 0) return entries
      console.error(`Ignoring live entries:\n${errors.join('\n')}`)
      return null
    })
    .catch((error: Error) => {
      console.warn(`Live entries not loaded: ${error.message}`)
      return null
    })
    .finally(() => (inFlight = null))
  return inFlight
}

/**
 * Starts with the built-in entries and swaps in newer ones if they arrive, on load
 * and whenever the tab comes back to the foreground.
 */
export function useLiveEntries(baked: Entry[], enabled: boolean) {
  const [state, setState] = useState({
    entries: baked,
    /** The first newer list is no longer on its way. */
    settled: !apiConfigured,
    /** The reader had scrolled or opened something, or this was a later refresh. */
    interrupted: false,
  })
  const shown = useRef(baked)
  const restore = useRef<(() => void) | null>(null)

  useEffect(() => {
    if (!enabled || !apiConfigured) return

    function revalidate() {
      void refresh()?.then((live) => {
        if (live === null || JSON.stringify(live) === JSON.stringify(shown.current)) {
          setState((previous) => ({ ...previous, settled: true }))
          return
        }
        const busy =
          scrollY > 0 || document.querySelector('.card-header[aria-expanded="true"]') !== null
        shown.current = live
        restore.current = holdPosition()
        setState((previous) => ({
          entries: live,
          settled: true,
          interrupted: previous.settled || busy,
        }))
      })
    }

    function onVisibilityChange() {
      if (document.visibilityState === 'visible') revalidate()
    }

    revalidate()
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => document.removeEventListener('visibilitychange', onVisibilityChange)
  }, [enabled])

  useLayoutEffect(() => {
    restore.current?.()
    restore.current = null
  }, [state.entries])

  return state
}
