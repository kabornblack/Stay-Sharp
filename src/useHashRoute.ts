import { useEffect, useState } from 'react'

export type HashRoute = {
  /** #/write is the editor; everything else is the list. */
  page: 'list' | 'write'
  /** Id from #/e/<id>, or null for the plain list and anything unrecognised. */
  entryId: string | null
  /** Changes on every hashchange, so arriving at the same id again still counts. */
  visit: number
}

function readHash(): Omit<HashRoute, 'visit'> {
  return {
    page: location.hash === '#/write' ? 'write' : 'list',
    entryId: /^#\/e\/([a-z0-9-]+)$/.exec(location.hash)?.[1] ?? null,
  }
}

export function useHashRoute(): HashRoute {
  const [route, setRoute] = useState<HashRoute>(() => ({ ...readHash(), visit: 0 }))

  useEffect(() => {
    const onHashChange = () =>
      setRoute((previous) => ({ ...readHash(), visit: previous.visit + 1 }))

    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  return route
}
