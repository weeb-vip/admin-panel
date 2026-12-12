import React, {useState} from 'react'
import {useMutation} from '@tanstack/react-query'
import Button, {ButtonColor} from '../../components/Button'
import {DataType, ScrapeApiError, ScrapeKind, ScrapeRun, ScrapeScope, TriggerRequest, triggerScrape} from '../../services/api/scrapes'

const SEASONS = ['WINTER', 'SPRING', 'SUMMER', 'FALL'] as const
const CRONJOBS = [
  {name: 'anime-scraper', label: 'Weekly new-anime scrape (anime-scraper)'},
  {name: 'anime-scraper-yearly', label: 'Yearly re-scrape of this year (anime-scraper-yearly)'},
  {name: 'tvdb-sync', label: 'TheTVDB sync (tvdb-sync)'},
]

const KINDS: { kind: ScrapeKind, label: string }[] = [
  {kind: 'seasonal', label: 'Season'},
  {kind: 'year', label: 'Year'},
  {kind: 'anime', label: 'Anime'},
  {kind: 'manga', label: 'Manga'},
  {kind: 'collect', label: 'Collect links'},
  {kind: 'cronjob', label: 'Scheduled job'},
]

// The season that starts next, which is the one usually being filled in.
function upcomingSeason(now = new Date()): { season: string, year: number } {
  const index = Math.floor(now.getMonth() / 3)
  return index === 3
    ? {season: 'WINTER', year: now.getFullYear() + 1}
    : {season: SEASONS[index + 1], year: now.getFullYear()}
}

const inputClass = 'border border-gray-300 rounded-md px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500'
const labelClass = 'block text-xs font-medium text-gray-600 mb-1'

interface Props {
  onStarted: (run: ScrapeRun) => void
}

export default function TriggerForm({onStarted}: Props) {
  const upcoming = upcomingSeason()
  const [kind, setKind] = useState<ScrapeKind>('seasonal')
  const [season, setSeason] = useState<string>(upcoming.season)
  const [year, setYear] = useState<number>(upcoming.year)
  const [scope, setScope] = useState<ScrapeScope>('all')
  const [days, setDays] = useState<number>(0)
  const [titles, setTitles] = useState<string>('')
  const [characters, setCharacters] = useState<boolean>(true)
  const [episodes, setEpisodes] = useState<boolean>(true)
  const [target, setTarget] = useState<'anime' | 'manga'>('anime')
  const [pages, setPages] = useState<number>(0)
  const [cronJob, setCronJob] = useState<string>(CRONJOBS[0].name)
  const [concurrency, setConcurrency] = useState<number>(1)
  const [busy, setBusy] = useState<string | null>(null)

  const takesData = kind === 'seasonal' || kind === 'year' || kind === 'anime'
  const scopes: ScrapeScope[] = kind === 'manga' ? ['all', 'titles'] : ['all', 'new', 'titles']

  const buildRequest = (force: boolean): TriggerRequest => {
    const req: TriggerRequest = {kind, force}
    if (kind !== 'cronjob') {
      req.concurrency = concurrency
    }
    if (takesData && !(characters && episodes)) {
      // "main" is always scraped; this only limits the extra crawls.
      req.data = ['main', ...(characters ? ['characters'] : []), ...(episodes ? ['episodes'] : [])] as DataType[]
    }
    switch (kind) {
      case 'seasonal':
        return {...req, season, year}
      case 'year':
        return {...req, year}
      case 'anime':
      case 'manga':
        return {
          ...req,
          scope,
          ...(scope === 'new' && days > 0 ? {days} : {}),
          ...(scope === 'titles' ? {titles: titles.split(/[\s,]+/).filter(Boolean)} : {}),
        }
      case 'collect':
        return {...req, target, ...(target === 'manga' && pages > 0 ? {pages} : {})}
      case 'cronjob':
        return {...req, cronJob}
    }
  }

  const mutation = useMutation({
    mutationFn: (force: boolean) => triggerScrape(buildRequest(force)),
    onSuccess: (run) => {
      setBusy(null)
      onStarted(run)
    },
    onError: (err: unknown) => {
      if (err instanceof ScrapeApiError && err.status === 409) {
        setBusy(err.message)
      }
    },
  })

  const start = (force: boolean) => {
    setBusy(null)
    mutation.reset()
    mutation.mutate(force)
  }

  const error = mutation.error instanceof ScrapeApiError && mutation.error.status !== 409
    ? mutation.error.message
    : mutation.error && !(mutation.error instanceof ScrapeApiError) ? String(mutation.error) : null

  return (
    <div className="border border-gray-200 rounded-lg p-4 bg-white">
      <h2 className="text-lg font-semibold mb-3">Start a scrape</h2>

      <div className="flex flex-wrap gap-1 mb-4" role="tablist">
        {KINDS.map((k) => (
          <button
            key={k.kind}
            role="tab"
            aria-selected={kind === k.kind}
            onClick={() => {
              setKind(k.kind)
              setScope('all')
              mutation.reset()
              setBusy(null)
            }}
            className={`px-3 py-1 rounded-full text-sm ${kind === k.kind ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
          >
            {k.label}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {kind === 'seasonal' && (
          <div className="flex gap-3">
            <div>
              <label className={labelClass} htmlFor="season">Season</label>
              <select id="season" className={inputClass} value={season} onChange={(e) => setSeason(e.target.value)}>
                {SEASONS.map((s) => <option key={s} value={s}>{s[0] + s.slice(1).toLowerCase()}</option>)}
              </select>
            </div>
            <div>
              <label className={labelClass} htmlFor="season-year">Year</label>
              <input id="season-year" type="number" className={`${inputClass} w-24`} value={year}
                     onChange={(e) => setYear(parseInt(e.target.value, 10) || 0)}/>
            </div>
          </div>
        )}

        {kind === 'year' && (
          <div>
            <label className={labelClass} htmlFor="year">Year</label>
            <input id="year" type="number" className={`${inputClass} w-24`} value={year}
                   onChange={(e) => setYear(parseInt(e.target.value, 10) || 0)}/>
            <p className="text-xs text-gray-500 mt-1">Re-scrapes every anime the catalogue holds for that year.</p>
          </div>
        )}

        {(kind === 'anime' || kind === 'manga') && (
          <>
            <div>
              <span className={labelClass}>Which {kind}</span>
              <div className="flex gap-4 text-sm">
                {scopes.map((s) => (
                  <label key={s} className="flex items-center gap-1.5">
                    <input type="radio" name="scope" checked={scope === s} onChange={() => setScope(s)}/>
                    {s === 'all' ? 'All' : s === 'new' ? 'New only' : 'Specific titles'}
                  </label>
                ))}
              </div>
              {scope === 'all' && (
                <p className="text-xs text-amber-700 mt-1">Every {kind} in the catalogue. This takes hours.</p>
              )}
            </div>
            {scope === 'new' && (
              <div>
                <label className={labelClass} htmlFor="days">Added in the last … days (0 = all new)</label>
                <input id="days" type="number" min={0} max={365} className={`${inputClass} w-24`} value={days}
                       onChange={(e) => setDays(parseInt(e.target.value, 10) || 0)}/>
              </div>
            )}
            {scope === 'titles' && (
              <div>
                <label className={labelClass} htmlFor="titles">MyAnimeList URLs or IDs, one per line</label>
                <textarea id="titles" rows={4} className={`${inputClass} w-full font-mono text-xs`} value={titles}
                          placeholder={`https://myanimelist.net/${kind}/${kind === 'anime' ? '52991' : '2'}\n${kind === 'anime' ? '5114' : '13'}`}
                          onChange={(e) => setTitles(e.target.value)}/>
              </div>
            )}
          </>
        )}

        {kind === 'collect' && (
          <div className="flex gap-3 items-end">
            <div>
              <label className={labelClass} htmlFor="target">Links for</label>
              <select id="target" className={inputClass} value={target}
                      onChange={(e) => setTarget(e.target.value as 'anime' | 'manga')}>
                <option value="anime">Anime</option>
                <option value="manga">Manga</option>
              </select>
            </div>
            {target === 'manga' && (
              <div>
                <label className={labelClass} htmlFor="pages">Ranking pages (0 = default)</label>
                <input id="pages" type="number" min={0} max={1700} className={`${inputClass} w-24`} value={pages}
                       onChange={(e) => setPages(parseInt(e.target.value, 10) || 0)}/>
              </div>
            )}
          </div>
        )}

        {kind === 'cronjob' && (
          <div>
            <label className={labelClass} htmlFor="cronjob">Run now, exactly as scheduled</label>
            <select id="cronjob" className={`${inputClass} w-full`} value={cronJob} onChange={(e) => setCronJob(e.target.value)}>
              {CRONJOBS.map((c) => <option key={c.name} value={c.name}>{c.label}</option>)}
            </select>
          </div>
        )}

        {takesData && (
          <div>
            <span className={labelClass}>Also scrape (metadata is always scraped)</span>
            <div className="flex gap-4 text-sm">
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={characters} onChange={(e) => setCharacters(e.target.checked)}/>
                Characters &amp; staff
              </label>
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={episodes} onChange={(e) => setEpisodes(e.target.checked)}/>
                Episodes
              </label>
            </div>
          </div>
        )}

        {kind !== 'cronjob' && (
          <div>
            <label className={labelClass} htmlFor="concurrency">Concurrent pages</label>
            <select id="concurrency" className={inputClass} value={concurrency}
                    onChange={(e) => setConcurrency(parseInt(e.target.value, 10))}>
              {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}{n === 1 ? ' (gentlest on MAL)' : ''}</option>)}
            </select>
          </div>
        )}
      </div>

      {busy && (
        <div className="mt-4 rounded-md bg-amber-50 border border-amber-200 p-3 text-sm text-amber-900">
          <p>{busy.replace(/^a scrape is already running: /, 'Already running: ')}</p>
          <p className="text-xs mt-1">Two scrapes at once hit MAL's rate limit sooner.</p>
          <div className="flex gap-2 mt-2">
            <Button color={ButtonColor.red} label="Start anyway" showLabel onClick={() => start(true)}/>
            <Button color={ButtonColor.transparent} label="Never mind" showLabel onClick={() => setBusy(null)}/>
          </div>
        </div>
      )}
      {error && (
        <p className="mt-4 rounded-md bg-red-50 border border-red-200 p-3 text-sm text-red-800">{error}</p>
      )}

      <div className="mt-4">
        <Button color={ButtonColor.blue} showLabel label={mutation.isLoading ? 'Starting…' : 'Start'}
                disabled={mutation.isLoading || !!busy} onClick={() => start(false)}/>
      </div>
    </div>
  )
}
