import {DataType, ScrapeKind, ScrapeScope, TriggerRequest} from '../../services/api/scrapes'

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
}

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
  if (kind !== 'cronjob') {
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
        ...(f.scope === 'titles' ? {titles: f.titles.split(/[\s,]+/).filter(Boolean)} : {}),
      }
    case 'collect':
      return {...req, target: f.target, ...(f.target === 'manga' && f.pages > 0 ? {pages: f.pages} : {})}
    case 'cronjob':
      return {...req, cronJob: f.cronJob}
  }
}
