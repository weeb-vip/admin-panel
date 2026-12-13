import {ChipTone} from '../../../components/Chip'
import {ErrorClass, ItemKind, ItemState, RunStatus, ScrapeItem, ScrapeRun} from '../../../services/api/scrapes'

export const KIND_LABEL: Record<ItemKind, { one: string, many: string }> = {
  season: {one: 'Season page', many: 'Season pages'},
  listing: {one: 'Listing page', many: 'Listing pages'},
  anime: {one: 'Anime', many: 'Anime'},
  manga: {one: 'Manga', many: 'Manga'},
  cast: {one: 'Cast list', many: 'Cast lists'},
  manga_cast: {one: 'Manga cast list', many: 'Manga cast lists'},
  episodes: {one: 'Episode list', many: 'Episode lists'},
  character: {one: 'Character', many: 'Characters'},
  person: {one: 'Voice actor', many: 'Voice actors'},
  anilist: {one: 'AniList title', many: 'AniList titles'},
  mangadex: {one: 'MangaDex title', many: 'MangaDex titles'},
  mangaupdates: {one: 'MangaUpdates series', many: 'MangaUpdates series'},
  page: {one: 'Page', many: 'Pages'},
}

export const kindLabel = (kind: ItemKind) => KIND_LABEL[kind]?.one ?? kind

// What a row is called: a cast or episode list is named by what it is, since
// its label is its anime's title, which the row above already shows.
export function itemTitle(item: ScrapeItem): string {
  if (item.kind === 'cast' || item.kind === 'episodes' || item.kind === 'manga_cast') return kindLabel(item.kind)
  return item.label || item.url
}

export const STATE_LABEL: Record<ItemState, string> = {
  queued: 'Up next',
  running: 'Running',
  retrying: 'Retrying',
  ok: 'Done',
  partial: 'Done · partial',
  failed: 'Failed',
}

export const STATE_TONE: Record<ItemState, ChipTone> = {
  queued: 'neutral',
  running: 'accent',
  retrying: 'amber',
  ok: 'green',
  partial: 'green',
  failed: 'red',
}

export const RUN_TONE: Record<RunStatus, ChipTone> = {
  pending: 'neutral',
  running: 'accent',
  succeeded: 'green',
  failed: 'red',
  cancelled: 'neutral',
  unknown: 'neutral',
}

// The run's status as the items tell it: a Job that exited 0 with failed
// items "succeeded with 6 failed".
export function runStatusText(run: ScrapeRun): { text: string, tone: ChipTone } {
  const p = run.progress
  if (p?.outcome === 'succeeded_with_failures') return {text: p.outcomeText || `Succeeded with ${p.failed} failed`, tone: 'amber'}
  if (p?.outcomeText && run.status !== 'running' && run.status !== 'pending') return {text: p.outcomeText, tone: RUN_TONE[run.status]}
  const text = run.status.charAt(0).toUpperCase() + run.status.slice(1)
  return {text, tone: RUN_TONE[run.status]}
}

// A short reason for a failure, with the scraper's own message in the title.
export function humanError(error?: string, cls?: ErrorClass): string {
  if (!error) return ''
  let m: RegExpMatchArray | null
  if (/No english or japanese title/i.test(error)) return 'No title on the page'
  if ((m = error.match(/Timeout hit: (\d+)/))) return `Task hit the ${Math.round(Number(m[1]) / 60000)}-min timeout`
  if ((m = error.match(/Navigation timeout of (\d+) ?ms/i))) return `Page did not load in ${Math.round(Number(m[1]) / 1000)}s`
  if (/Protocol error|Target closed|Session closed|detached Frame/i.test(error)) return 'Browser session closed'
  if (cls === 'database' || /QueryFailedError|deadlock|duplicate key/i.test(error)) return 'Database error: ' + error.replace(/^QueryFailedError:\s*/, '')
  return error.length > 90 ? error.slice(0, 88) + '…' : error
}

// The same for a warning that made a page partial.
export function humanWarning(w?: string): string {
  if (!w) return ''
  let m: RegExpMatchArray | null
  if ((m = w.match(/Page load timed out after (\d+) ?ms/i))) return `Slow page (${Math.round(Number(m[1]) / 1000)}s); kept what loaded`
  if (/Protocol error|Target closed|Session closed/i.test(w)) return 'Browser session closed part-way'
  return w.length > 70 ? w.slice(0, 68) + '…' : w
}

export function duration(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 60) return `${s}s`
  if (s < 3600) return `${Math.floor(s / 60)}m ${s % 60}s`
  return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`
}

export const n = (v: number) => v.toLocaleString()

export const clock = (iso?: string) =>
  iso ? new Date(iso).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false}) : ''
