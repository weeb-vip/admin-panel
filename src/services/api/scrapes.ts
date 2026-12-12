// Client for scraper-api's /api/scrapes, served on this origin through the
// admin panel's oauth2-proxy (and by the Vite dev proxy locally).

const BASE = '/api/scrapes'

export type ScrapeKind = 'seasonal' | 'year' | 'anime' | 'manga' | 'collect' | 'cronjob'
export type ScrapeScope = 'all' | 'new' | 'titles'
export type DataType = 'main' | 'characters' | 'episodes'
export type RunStatus = 'pending' | 'running' | 'succeeded' | 'failed'

export interface TriggerRequest {
  kind: ScrapeKind
  season?: string
  year?: number
  scope?: ScrapeScope
  days?: number
  titles?: string[]
  data?: DataType[]
  target?: 'anime' | 'manga'
  pages?: number
  cronJob?: string
  concurrency?: number
  force?: boolean
}

export interface ScrapeRun {
  name: string
  kind: string
  summary: string
  cronJob: string
  scheduled: boolean
  triggeredBy?: string
  status: RunStatus
  reason?: string
  createdAt: string
  finishedAt?: string
  pod?: string
  command?: string[]
}

export class ScrapeApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(BASE + path, {
    credentials: 'same-origin',
    headers: {'Content-Type': 'application/json'},
    ...init,
  })
  if (res.status === 204) {
    return undefined as T
  }
  const body = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new ScrapeApiError(body.error || `${res.status} ${res.statusText}`, res.status)
  }
  return body as T
}

export const listRuns = async (): Promise<ScrapeRun[]> =>
  (await call<{ runs: ScrapeRun[] }>('/?limit=50')).runs

export const triggerScrape = (req: TriggerRequest): Promise<ScrapeRun> =>
  call<ScrapeRun>('/', {method: 'POST', body: JSON.stringify(req)})

export const cancelRun = (name: string): Promise<void> =>
  call<void>(`/${encodeURIComponent(name)}`, {method: 'DELETE'})

export interface LogHandlers {
  onLine: (line: string) => void
  onStatus: (status: string) => void
  onEnd: (run: ScrapeRun) => void
  onError: (message: string) => void
}

// Follows a run's logs. Returns a function that stops following.
export function followLogs(name: string, handlers: LogHandlers, tail = 1000): () => void {
  const source = new EventSource(`${BASE}/${encodeURIComponent(name)}/logs?follow=1&tail=${tail}`)
  let ended = false
  source.addEventListener('log', (e) => handlers.onLine((e as MessageEvent).data))
  source.addEventListener('status', (e) => handlers.onStatus((e as MessageEvent).data))
  source.addEventListener('end', (e) => {
    ended = true
    source.close()
    handlers.onEnd(JSON.parse((e as MessageEvent).data))
  })
  // The server's own "error" event, distinct from a connection error.
  source.addEventListener('error', (e) => {
    const data = (e as MessageEvent).data
    if (data) {
      handlers.onError(data)
    }
  })
  source.onerror = () => {
    // EventSource reconnects on its own and would replay the tail; once the
    // run has ended or the stream broke, stop rather than duplicate lines.
    if (!ended) {
      handlers.onError('log stream disconnected')
    }
    source.close()
  }
  return () => {
    ended = true
    source.close()
  }
}
