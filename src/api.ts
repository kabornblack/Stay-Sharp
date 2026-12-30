import type { Entry } from './types'

export type Scope = 'public' | 'private'
export type EntryFile = { entries: Entry[]; sha: string }
export type WriteResult = { commit: string | null; sha: string }

/** status is 0 when no answer arrived (offline, CORS refusal or timeout). */
export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

// "/" means the API is served from the same origin, through a rewrite.
const configured = import.meta.env.VITE_API_URL as string | undefined
export const apiConfigured = Boolean(configured)
const BASE = (configured ?? '').replace(/\/$/, '')

type Options = { method?: string; body?: unknown; timeout?: number }

/** Every call goes through here, so failures always arrive as ApiError. */
async function request<T>(path: string, { method, body, timeout = 60_000 }: Options = {}): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${BASE}${path}`, {
      method,
      credentials: 'include',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeout),
    })
  } catch {
    throw new ApiError(0, 'No answer from the server.')
  }

  const data = await response.json().catch(() => null)
  if (!response.ok) {
    throw new ApiError(response.status, data?.error ?? `The server answered ${response.status}.`)
  }
  // For example a static host answering /api/* with its own HTML page.
  if (data === null) throw new ApiError(response.status, 'The server sent an unreadable answer.')
  return data as T
}

const query = (params: Record<string, string>) => `?${new URLSearchParams(params)}`

/** Tells the other tabs of this browser that the content may have changed. */
export const CHANGES_CHANNEL = 'content-changed'

// Announced on failure too: an unanswered write may still have happened.
const announced = <T,>(write: Promise<T>) =>
  write.finally(() => {
    const channel = new BroadcastChannel(CHANGES_CHANNEL)
    channel.postMessage(null)
    channel.close()
  })

export const api = {
  /** Unchecked: the caller validates what comes back. */
  publicEntries: (timeout: number) =>
    request<{ entries?: unknown }>('/api/public/entries', { timeout }),
  health: (timeout: number) => request<{ ok: true }>('/api/health', { timeout }),
  me: () => request<{ authenticated: boolean }>('/api/me'),
  login: (password: string) => request('/api/login', { method: 'POST', body: { password } }),
  logout: () => request('/api/logout', { method: 'POST' }),
  list: (scope: Scope) => request<EntryFile>(`/api/entries${query({ scope })}`),
  save: (scope: Scope, entry: Entry, baseSha: string) =>
    announced(
      request<WriteResult>(`/api/entries${query({ scope })}`, {
        method: 'POST',
        body: { entry, baseSha },
      }),
    ),
  remove: (scope: Scope, id: string, baseSha: string) =>
    announced(
      request<WriteResult>(`/api/entries/${encodeURIComponent(id)}${query({ scope, baseSha })}`, {
        method: 'DELETE',
      }),
    ),
}

const WAKE_LIMIT_MS = 150_000

/** Resolves once the server answers. A sleeping instance can take about a minute. */
export async function wakeServer(): Promise<void> {
  const deadline = Date.now() + WAKE_LIMIT_MS
  for (;;) {
    try {
      await api.health(Math.max(1_000, Math.min(70_000, deadline - Date.now())))
      return
    } catch (error) {
      if (Date.now() + 3_000 >= deadline) throw error
      await new Promise((resolve) => setTimeout(resolve, 3_000))
    }
  }
}
