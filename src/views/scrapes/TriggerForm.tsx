import React, {useState} from 'react'
import {useMutation} from '@tanstack/react-query'
import Button, {ButtonColor} from '../../components/Button'
import Panel from '../../components/Panel'
import Chip from '../../components/Chip'
import ErrorBanner from '../../components/ErrorBanner'
import {AniListMode, ScrapeApiError, ScrapeKind, ScrapeRun, ScrapeScope, triggerScrape} from '../../services/api/scrapes'
import {buildTriggerRequest, extraCrawls, usesConcurrency} from './triggerRequest'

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
  {kind: 'anilist', label: 'AniList'},
  {kind: 'cronjob', label: 'Scheduled job'},
]

// The season that starts next, which is the one usually being filled in.
function upcomingSeason(now = new Date()): { season: string, year: number } {
  const index = Math.floor(now.getMonth() / 3)
  return index === 3
    ? {season: 'WINTER', year: now.getFullYear() + 1}
    : {season: SEASONS[index + 1], year: now.getFullYear()}
}

const inputClass = 'field'
const labelClass = 'field-label'

const ANILIST_MODES: { mode: AniListMode, label: string }[] = [
  {mode: 'season', label: 'A season'},
  {mode: 'ids', label: 'Specific titles'},
  {mode: 'updated', label: 'Recently updated'},
]

// The season and year pickers, shared by the Season and AniList tabs.
function SeasonPicker({idPrefix, season, year, onSeason, onYear}: {
  idPrefix: string
  season: string
  year: number
  onSeason: (season: string) => void
  onYear: (year: number) => void
}) {
  return (
    <div className="flex gap-3">
      <div>
        <label className={labelClass} htmlFor={`${idPrefix}season`}>Season</label>
        <select id={`${idPrefix}season`} className={inputClass} value={season} onChange={(e) => onSeason(e.target.value)}>
          {SEASONS.map((s) => <option key={s} value={s}>{s[0] + s.slice(1).toLowerCase()}</option>)}
        </select>
      </div>
      <div>
        <label className={labelClass} htmlFor={`${idPrefix}season-year`}>Year</label>
        <input id={`${idPrefix}season-year`} type="number" className={`${inputClass} w-24`} value={year}
               onChange={(e) => onYear(parseInt(e.target.value, 10) || 0)}/>
      </div>
    </div>
  )
}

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
  const [aniMode, setAniMode] = useState<AniListMode>('season')
  const [aniIds, setAniIds] = useState<string>('')
  const [aniDays, setAniDays] = useState<number>(7)
  const [aniLimit, setAniLimit] = useState<number>(0)
  const [dryRun, setDryRun] = useState<boolean>(false)
  const [busy, setBusy] = useState<string | null>(null)

  const extras = extraCrawls(kind)
  const scopes: ScrapeScope[] = kind === 'manga' ? ['all', 'titles'] : ['all', 'new', 'titles']

  const buildRequest = (force: boolean) => buildTriggerRequest({
    kind, season, year, scope, days, titles, characters, episodes, target, pages, cronJob, concurrency,
    aniMode, aniIds, aniDays, aniLimit, dryRun,
  }, force)

  // A season sync is anime only, so manga moves to recently updated.
  const setAniTarget = (t: 'anime' | 'manga') => {
    setTarget(t)
    if (t === 'manga' && aniMode === 'season') setAniMode('updated')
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
    <Panel title="Start a scrape">
      <div className="seg mb-5" role="tablist" aria-label="What to scrape">
        {KINDS.map((k) => (
          <Chip
            key={k.kind}
            role="tab"
            ariaSelected={kind === k.kind}
            selected={kind === k.kind}
            onClick={() => {
              setKind(k.kind)
              setScope('all')
              mutation.reset()
              setBusy(null)
            }}
          >
            {k.label}
          </Chip>
        ))}
      </div>

      <div className="space-y-4">
        {kind === 'seasonal' && (
          <SeasonPicker idPrefix="" season={season} year={year} onSeason={setSeason} onYear={setYear}/>
        )}

        {kind === 'year' && (
          <div>
            <label className={labelClass} htmlFor="year">Year</label>
            <input id="year" type="number" className={`${inputClass} w-24`} value={year}
                   onChange={(e) => setYear(parseInt(e.target.value, 10) || 0)}/>
            <p className="field-hint">Re-scrapes every anime the catalogue holds for that year.</p>
          </div>
        )}

        {(kind === 'anime' || kind === 'manga') && (
          <>
            <div>
              <span className={labelClass}>Which {kind}</span>
              <div className="flex flex-wrap gap-x-5 gap-y-2">
                {scopes.map((s) => (
                  <label key={s} className="check">
                    <input type="radio" name="scope" checked={scope === s} onChange={() => setScope(s)}/>
                    {s === 'all' ? 'All' : s === 'new' ? 'New only' : 'Specific titles'}
                  </label>
                ))}
              </div>
              {scope === 'all' && (
                <p className="field-hint !text-weeb-amber">Every {kind} in the catalogue. This takes hours.</p>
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
                <textarea id="titles" rows={4} className={`${inputClass} w-full num`} value={titles}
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

        {kind === 'anilist' && (
          <>
            <div>
              <span className={labelClass}>Sync</span>
              <div className="flex flex-wrap gap-x-5 gap-y-2">
                {(['anime', 'manga'] as const).map((t) => (
                  <label key={t} className="check">
                    <input type="radio" name="anilist-target" checked={target === t} onChange={() => setAniTarget(t)}/>
                    {t === 'anime' ? 'Anime' : 'Manga'}
                  </label>
                ))}
              </div>
            </div>
            <div>
              <span className={labelClass}>Which titles</span>
              <div className="flex flex-wrap gap-x-5 gap-y-2">
                {ANILIST_MODES.map((m) => {
                  const off = m.mode === 'season' && target === 'manga'
                  return (
                    <label key={m.mode} className={`check${off ? ' opacity-50 cursor-not-allowed' : ''}`}
                           title={off ? 'Seasons are for anime only' : undefined}>
                      <input type="radio" name="anilist-mode" checked={aniMode === m.mode} disabled={off}
                             onChange={() => setAniMode(m.mode)}/>
                      {m.label}
                    </label>
                  )
                })}
              </div>
            </div>
            {aniMode === 'season' && (
              <SeasonPicker idPrefix="anilist-" season={season} year={year} onSeason={setSeason} onYear={setYear}/>
            )}
            {aniMode === 'ids' && (
              <div>
                <label className={labelClass} htmlFor="anilist-ids">AniList URLs or IDs, one per line</label>
                <textarea id="anilist-ids" rows={4} className={`${inputClass} w-full num`} value={aniIds}
                          placeholder={`https://anilist.co/${target}/${target === 'anime' ? '5114' : '30002'}\n${target === 'anime' ? '21' : '30013'}`}
                          onChange={(e) => setAniIds(e.target.value)}/>
              </div>
            )}
            {aniMode === 'updated' && (
              <div>
                <label className={labelClass} htmlFor="anilist-days">Updated on AniList in the last … days</label>
                <input id="anilist-days" type="number" min={1} max={365} className={`${inputClass} w-24`} value={aniDays}
                       onChange={(e) => setAniDays(parseInt(e.target.value, 10) || 0)}/>
              </div>
            )}
            <div>
              <label className={labelClass} htmlFor="anilist-limit">At most … titles (0 = no cap)</label>
              <input id="anilist-limit" type="number" min={0} className={`${inputClass} w-24`} value={aniLimit}
                     onChange={(e) => setAniLimit(parseInt(e.target.value, 10) || 0)}/>
            </div>
            <div>
              <label className="check">
                <input type="checkbox" checked={dryRun} onChange={(e) => setDryRun(e.target.checked)}/>
                Dry run (show changes, write nothing)
              </label>
              <p className="field-hint">
                AniList allows about 25 requests a minute, so large syncs take a while.
              </p>
            </div>
          </>
        )}

        {kind === 'cronjob' && (
          <div>
            <label className={labelClass} htmlFor="cronjob">Run now, exactly as scheduled</label>
            <select id="cronjob" className={`${inputClass} w-full`} value={cronJob} onChange={(e) => setCronJob(e.target.value)}>
              {CRONJOBS.map((c) => <option key={c.name} value={c.name}>{c.label}</option>)}
            </select>
          </div>
        )}

        {extras.length > 0 && (
          <div>
            <span className={labelClass}>Also scrape (metadata is always scraped)</span>
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              <label className="check">
                <input type="checkbox" checked={characters} onChange={(e) => setCharacters(e.target.checked)}/>
                {kind === 'manga' ? 'Characters' : <>Characters &amp; staff</>}
              </label>
              {extras.includes('episodes') && (
                <label className="check">
                  <input type="checkbox" checked={episodes} onChange={(e) => setEpisodes(e.target.checked)}/>
                  Episodes
                </label>
              )}
            </div>
          </div>
        )}

        {usesConcurrency(kind) && (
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
        <ErrorBanner className="mt-5" severity="warning"
                     message={busy.replace(/^a scrape is already running: /, 'Already running: ')}
                     detail={kind === 'anilist'
                       ? 'Two AniList syncs at once share its request budget, so each runs at half the speed.'
                       : 'Two scrapes at once hit MAL\'s rate limit sooner.'}>
          <div className="flex flex-wrap gap-2">
            <Button color={ButtonColor.red} label="Start anyway" showLabel size="xs" onClick={() => start(true)}/>
            <Button color={ButtonColor.transparent} label="Never mind" showLabel size="xs" onClick={() => setBusy(null)}/>
          </div>
        </ErrorBanner>
      )}
      {error && (
        <ErrorBanner className="mt-5" message={error}/>
      )}

      <div className="mt-5 pt-5 border-t border-weeb-border">
        <Button color={ButtonColor.blue} showLabel label={mutation.isLoading ? 'Starting…' : 'Start'}
                disabled={mutation.isLoading || !!busy} onClick={() => start(false)}/>
      </div>
    </Panel>
  )
}
