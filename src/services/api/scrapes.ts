// Client for scraper-api's /api/scrapes, served on this origin through the
// admin panel's oauth2-proxy (and by the Vite dev proxy locally).

const BASE = '/api/scrapes'

export type ScrapeKind = 'seasonal' | 'year' | 'anime' | 'manga' | 'collect' | 'anilist' | 'cronjob'
// Which titles an AniList sync fetches.
export type AniListMode = 'season' | 'ids' | 'updated'
export type ScrapeScope = 'all' | 'new' | 'titles'
export type DataType = 'main' | 'characters' | 'episodes'
export type RunStatus = 'pending' | 'running' | 'succeeded' | 'failed' | 'cancelled' | 'unknown'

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
  // anilist: which titles; titles holds AniList ids or URLs for mode ids.
  mode?: AniListMode
  // anilist updated: a window back from now, e.g. "7d".
  updatedSince?: string
  // anilist: fetch and compare, write nothing.
  dryRun?: boolean
  // anilist: sync at most this many titles.
  limit?: number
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
  // The run's scraper sends per-item progress. False: it only logs, so no
  // items will appear. Absent from older APIs.
  reportsProgress?: boolean
  status: RunStatus
  reason?: string
  createdAt: string
  finishedAt?: string
  pod?: string
  command?: string[]
  // Item counts, when the scraper reported progress for this run.
  progress?: RunProgress
  // The Job is gone (48h after it finished); this is what was recorded.
  archived?: boolean
  // The scrape request that started this run with others.
  request?: string
}

// What the run's items say about it -- e.g. a Job that "succeeded" with
// items that failed every attempt.
export type RunOutcome = 'succeeded' | 'succeeded_with_failures' | 'failed' | 'cancelled'

export interface RunProgress {
  known: number
  done: number
  partial: number
  failed: number
  running: number
  retrying: number
  queued: number
  outcome?: RunOutcome
  outcomeText?: string
}

// ── Per-item progress (scraper-api folds the scraper's NATS events) ──────────

export type ItemKind =
  'season' | 'listing' | 'anime' | 'manga' | 'cast' | 'manga_cast' | 'episodes' | 'character' | 'person' | 'anilist'
  | 'mangadex' | 'mangaupdates' | 'page'
export type ItemState = 'queued' | 'running' | 'retrying' | 'ok' | 'partial' | 'failed'
export type ErrorClass = 'timeout' | 'parse' | 'session' | 'database' | 'other'

export interface Counts {
  queued: number
  running: number
  retrying: number
  ok: number
  partial: number
  failed: number
  // Every item queued so far: a floor on the run's size while it grows.
  known: number
  // ok + partial + failed: will not run again.
  finished: number
  // ok + partial.
  done: number
}

export interface KindCounts extends Counts {
  kind: ItemKind
}

export interface SeriesPoint {
  t: string
  known: number
  finished: number
  failed: number
}

export interface Eta {
  state: 'finished' | 'not_yet' | 'estimate' | 'unknown'
  seconds?: number
  growing: boolean
  note: string
}

export interface RunSummary {
  run: string
  hasEvents: boolean
  live: boolean
  startedAt?: string
  lastEventAt?: string
  endedAt?: string
  workers: number
  counts: Counts
  byKind: KindCounts[]
  series: SeriesPoint[]
  stepSeconds: number
  // The last two minutes: items queued and finished in it.
  window: { seconds: number, queued: number, finished: number }
  throughputPerMin: number
  eta: Eta
  deduped: number
  lastSeq: number
  // How many items the run expects in all, when its scraper could say (an
  // AniList sync reads its queries' totals); absent otherwise. expectedMore:
  // it can still grow, so it is a floor.
  expected?: number
  expectedMore?: boolean
  // The scraper's passes (processes) in the run that sent their start and
  // their summary: the AniList CronJob syncs anime, then manga, in one run.
  // Absent from an older API.
  passesStarted?: number
  passesEnded?: number
}

export interface Below {
  total: number
  ok: number
  partial: number
  failed: number
  running: number
  retrying: number
  queued: number
  finished: number
  // Descendants that match the active filter.
  matching: number
}

export interface Attempt {
  n: number
  worker: number
  startedAt?: string
  ms: number
  outcome: 'running' | 'ok' | 'partial' | 'error'
  error?: string
  errorClass?: ErrorClass
  warnings?: string[]
}

export interface ScrapeItem {
  id: string
  kind: ItemKind
  parent: string | null
  depth: number
  label: string
  url: string
  state: ItemState
  attempt: number
  maxAttempts: number
  worker?: number
  queuedAt: string
  startedAt?: string
  finishedAt?: string
  durationMs: number
  error?: string
  errorClass?: ErrorClass
  warnings?: string[]
  // 1-based place in the FIFO queue, for queued and retrying items.
  queuePosition?: number
  children: number
  // Everything queued below this item (not counting it).
  below?: Below
  // Set when a filter is on: whether this item matches, or is listed for
  // what matches below it.
  matches?: boolean
  retryable: boolean
  attempts?: Attempt[]
  lastSeq: number
}

export interface ItemsPage {
  items: ScrapeItem[]
  total: number
  nextCursor?: string
  filtered: boolean
}

export interface ItemDetail {
  item: ScrapeItem
  // From the top of the tree down to the item's parent.
  path: ScrapeItem[]
  childrenByKind: Record<string, number>
}

export type StateFilter = 'all' | 'problems' | 'failed' | 'running' | 'queued' | 'done'
// active: running first (latest start first), then retrying, then the most
// recently finished, then queued in queue order. finished: most recently
// finished first. slowest: longest duration first.
export type ItemSort = 'active' | 'problems' | 'finished' | 'slowest' | 'queue' | 'recent' | 'az'

export interface ItemsQuery {
  // 'root' for the top level; leave out for a flat list.
  parent?: string
  state?: StateFilter
  kind?: ItemKind
  q?: string
  sort?: ItemSort
  cursor?: string
  limit?: number
}

export interface ProgressChanges {
  lastSeq: number
  counts: Counts
  items: ScrapeItem[]
  more: boolean
  ended: boolean
}

export interface RetryPlan {
  failed: number
  retrying: number
  byKind: Record<string, number>
  skipped: { id: string, kind: ItemKind, label: string, reason: string }[] | null
  remaining: number
  mode: 'titles' | 'items' | ''
  description: string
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

// ── Scrape requests: one question for every source ──────────────────────────
// The form is drawn from GET /sources (scraper-api's source registry) and
// knows nothing about any one source.

export type Media = 'anime' | 'manga'
export type TitleScope = 'season' | 'year' | 'ids' | 'updated' | 'catalog' | 'all'
export type ScopeField = 'season' | 'year' | 'titles' | 'since'

export interface ScopeSupport {
  scope: TitleScope
  supported: boolean
  reason?: string
  note?: string
  // Recently updated: the source also takes since "all" (every new title).
  allNew?: boolean
}

export interface MediaSupport {
  media: Media
  supported: boolean
  reason?: string
  scopes?: ScopeSupport[]
}

export interface OptionChoice {
  value: string
  label: string
  media?: Media[]
  // Always in the list: shown ticked and locked.
  required?: boolean
}

export interface SourceOption {
  id: string
  label: string
  short?: string
  help?: string
  type: 'bool' | 'int' | 'choices'
  default: boolean | number | string[]
  min?: number
  max?: number
  choices?: OptionChoice[]
  media?: Media[]
  scopes?: TitleScope[]
}

export interface ScrapeSource {
  id: string
  label: string
  description: string
  exclusive: boolean
  titleFormats?: string
  media: MediaSupport[]
  options: SourceOption[]
  // The run page's line under its progress bar; absent: no caption.
  runCaption?: string
  // The lines beside the run page's chart and work list; absent: none.
  chartCaption?: string
  workListCaption?: string
  // The run kinds and item kinds this source's runs carry (absent from
  // older APIs).
  runKinds?: string[]
  itemKinds?: string[]
}

export interface SourceCatalog {
  media: { id: Media, label: string }[]
  scopes: { id: TitleScope, label: string, help?: string, fields: ScopeField[] | null }[]
  seasons: string[]
  // The years a season or year scope takes.
  years: { min: number, max: number }
  // The Recently updated window, in days, and the windows offered first.
  since: { minDays: number, maxDays: number, presets: number[] }
  sources: ScrapeSource[]
}

export type OptionValue = boolean | number | string[]

export interface ScrapeRequest {
  media: Media
  scope: { type: TitleScope, season?: string, year?: number, titles?: string[], since?: string }
  sources: { id: string, options?: Record<string, OptionValue> }[]
  force?: boolean
}

export interface PlannedRun {
  source: string
  kind: string
  summary: string
  // Null when the run could not be planned (see error).
  command: string[] | null
  note?: string
  exclusive: boolean
  // Why this run cannot be planned (no command then): the request would
  // be refused for it.
  error?: string
}

export interface RequestResult {
  id: string
  runs: ScrapeRun[]
}

export const getSources = (): Promise<SourceCatalog> => call<SourceCatalog>('/sources')

export const previewRequest = async (req: ScrapeRequest): Promise<PlannedRun[]> =>
  (await call<{ runs: PlannedRun[] }>('/requests/preview', {method: 'POST', body: JSON.stringify(req)})).runs

export const startRequest = (req: ScrapeRequest): Promise<RequestResult> =>
  call<RequestResult>('/requests', {method: 'POST', body: JSON.stringify(req)})

export const cancelRun = (name: string): Promise<void> =>
  call<void>(`/${encodeURIComponent(name)}`, {method: 'DELETE'})

const runPath = (name: string) => `/${encodeURIComponent(name)}`

export const getRun = (name: string): Promise<ScrapeRun> => call<ScrapeRun>(runPath(name))

export const getSummary = (name: string): Promise<RunSummary> =>
  call<RunSummary>(`${runPath(name)}/summary`)

export const listItems = (name: string, query: ItemsQuery): Promise<ItemsPage> => {
  const params = new URLSearchParams()
  for (const [k, v] of Object.entries(query)) {
    if (v !== undefined && v !== '' && v !== null) params.set(k, String(v))
  }
  return call<ItemsPage>(`${runPath(name)}/items?${params}`)
}

export const getItem = (name: string, id: string): Promise<ItemDetail> =>
  call<ItemDetail>(`${runPath(name)}/items/${encodeURIComponent(id)}`)

export interface RetryOptions {
  ids?: string[]
  dryRun?: boolean
  force?: boolean
}

export const retryRun = (name: string, opts: RetryOptions): Promise<{ plan: RetryPlan, run?: ScrapeRun }> =>
  call(`${runPath(name)}/retry`, {method: 'POST', body: JSON.stringify(opts)})

export interface LogHandlers {
  onLine: (line: string) => void
  onStatus: (status: string) => void
  onEnd: (run: ScrapeRun) => void
  onError: (message: string) => void
  // Items that changed, every couple of seconds while the run is live.
  onProgress?: (changes: ProgressChanges) => void
}

// Follows a run's logs. Returns a function that stops following.
export function followLogs(name: string, handlers: LogHandlers, tail = 1000): () => void {
  const source = new EventSource(`${BASE}/${encodeURIComponent(name)}/logs?follow=1&tail=${tail}`)
  let ended = false
  source.addEventListener('log', (e) => handlers.onLine((e as MessageEvent).data))
  source.addEventListener('status', (e) => handlers.onStatus((e as MessageEvent).data))
  source.addEventListener('progress', (e) => handlers.onProgress?.(JSON.parse((e as MessageEvent).data)))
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
