import {AniListMode, DataType, ScrapeKind, ScrapeScope, TriggerRequest} from '../../services/api/scrapes'

// What the "Start a scrape" form holds; only the fields the kind uses are sent.
export interface TriggerFormState {
  kind: ScrapeKind
  season: string
  year: number
  scope: ScrapeScope
  days: number
  titles: string
  characters: boolean
  episodes: boolean
  target: 'anime' | 'manga'
  pages: number
  cronJob: string
  concurrency: number
  // anilist (target is anime or manga, season and year the season picker's)
  aniMode: AniListMode
  aniIds: string
  aniDays: number
  aniLimit: number
  dryRun: boolean
}

// Kinds that load pages from MAL, where the concurrency choice applies.
export const usesConcurrency = (kind: ScrapeKind) => kind !== 'cronjob' && kind !== 'anilist'

// Splits pasted titles or ids on whitespace and commas.
const splitList = (text: string) => text.split(/[\s,]+/).filter(Boolean)

// Which "Also scrape" boxes a kind shows. Manga pages queue a characters
// crawl and nothing else.
export function extraCrawls(kind: ScrapeKind): ('characters' | 'episodes')[] {
  switch (kind) {
    case 'seasonal':
    case 'year':
    case 'anime':
      return ['characters', 'episodes']
    case 'manga':
      return ['characters']
    default:
      return []
  }
}

export function buildTriggerRequest(f: TriggerFormState, force: boolean): TriggerRequest {
  const {kind} = f
  const req: TriggerRequest = {kind, force}
  if (usesConcurrency(kind)) {
    req.concurrency = f.concurrency
  }
  const extras = extraCrawls(kind)
  const wanted = extras.filter((d) => (d === 'characters' ? f.characters : f.episodes))
  if (wanted.length < extras.length) {
    // "main" is always scraped; this only limits the extra crawls. With every
    // box ticked nothing is sent, which means everything.
    req.data = ['main', ...wanted] as DataType[]
  }
  switch (kind) {
    case 'seasonal':
      return {...req, season: f.season, year: f.year}
    case 'year':
      return {...req, year: f.year}
    case 'anime':
    case 'manga':
      return {
        ...req,
        scope: f.scope,
        ...(f.scope === 'new' && f.days > 0 ? {days: f.days} : {}),
        ...(f.scope === 'titles' ? {titles: splitList(f.titles)} : {}),
      }
    case 'collect':
      return {...req, target: f.target, ...(f.target === 'manga' && f.pages > 0 ? {pages: f.pages} : {})}
    case 'anilist':
      return {...req, ...aniListFields(f)}
    case 'cronjob':
      return {...req, cronJob: f.cronJob}
  }
}

function aniListFields(f: TriggerFormState): Partial<TriggerRequest> {
  // A season is anime only: the form moves manga off it, and the API refuses it.
  const fields: Partial<TriggerRequest> = {target: f.target, mode: f.aniMode}
  switch (f.aniMode) {
    case 'season':
      Object.assign(fields, {season: f.season, year: f.year})
      break
    case 'ids':
      fields.titles = splitList(f.aniIds)
      break
    case 'updated':
      fields.updatedSince = `${f.aniDays}d`
      break
  }
  if (f.aniLimit > 0) fields.limit = f.aniLimit
  if (f.dryRun) fields.dryRun = true
  return fields
}
