import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { api, apiConfigured } from './api'
import { checkEntries } from './content/schema'
import { holdPosition } from './holdPosition'
import type { Entry } from './types'

const TIMEOUT_MS = 10_000

// One request per page load, however often the hook runs.
let request: Promise<Entry[] | null> | undefined

/** Null means "keep what is on screen": no answer, or one that cannot be trusted. */
function fetchLive(): Promise<Entry[] | null> {
  request ??= api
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
  return request
}

/** Starts with the built-in entries and swaps in newer ones if they arrive. */
export function useLiveEntries(baked: Entry[], enabled: boolean) {
  const [state, setState] = useState({
    entries: baked,
    /** No newer list is still on its way. */
    settled: !apiConfigured,
    /** The reader had scrolled or opened something before the list changed. */
    interrupted: false,
  })
  const restore = useRef<(() => void) | null>(null)

  useEffect(() => {
    if (!enabled || !apiConfigured) return
    let cancelled = false
    void fetchLive().then((live) => {
      if (cancelled) return
      if (live === null || JSON.stringify(live) === JSON.stringify(baked)) {
        setState((previous) => ({ ...previous, settled: true }))
        return
      }
      const interrupted =
        scrollY > 0 || document.querySelector('.card-header[aria-expanded="true"]') !== null
      restore.current = holdPosition()
      setState({ entries: live, settled: true, interrupted })
    })
    return () => {
      cancelled = true
    }
  }, [baked, enabled])

  useLayoutEffect(() => {
    restore.current?.()
    restore.current = null
  }, [state.entries])

  return state
}
