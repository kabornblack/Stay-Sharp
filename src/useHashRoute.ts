import { useEffect, useState } from 'react'

export type HashRoute = {
  /** Id from #/e/<id>, or null for the plain list and anything unrecognised. */
  entryId: string | null
  /** Changes on every hashchange, so arriving at the same id again still counts. */
  visit: number
}

function readEntryId(): string | null {
  return /^#\/e\/([a-z0-9-]+)$/.exec(location.hash)?.[1] ?? null
}

export function useHashRoute(): HashRoute {
  const [route, setRoute] = useState<HashRoute>(() => ({ entryId: readEntryId(), visit: 0 }))

  useEffect(() => {
    const onHashChange = () =>
      setRoute((previous) => ({ entryId: readEntryId(), visit: previous.visit + 1 }))

    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  return route
}
