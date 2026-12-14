import React, {useState} from 'react'
import {useMutation} from '@tanstack/react-query'
import Button, {ButtonColor} from '../../components/Button'
import Panel from '../../components/Panel'
import ErrorBanner from '../../components/ErrorBanner'
import {ScrapeApiError, ScrapeRun, triggerScrape, TriggerRequest} from '../../services/api/scrapes'
import {NumberField} from './RequestForm'
import {clampInt} from './scrapeRequest'

// The two things that are not a scrape request: run a CronJob exactly as
// scheduled, and MAL's link collection (maintenance: it finds pages to
// scrape later and scrapes none of them).

const CRONJOBS = [
  {name: 'anime-scraper', label: 'Weekly new-anime scrape'},
  {name: 'anime-scraper-yearly', label: 'Yearly re-scrape of this year'},
  {name: 'tvdb-sync', label: 'TheTVDB sync'},
]

type Action = 'cronjob' | 'collect'

// scraper-api refuses more: MAL's manga ranking is about that long.
export const MAX_RANKING_PAGES = 1700

export function otherActionRequest(action: Action, f: { cronJob: string, target: 'anime' | 'manga', pages: number, concurrency: number }, force: boolean): TriggerRequest {
  if (action === 'cronjob') return {kind: 'cronjob', cronJob: f.cronJob, force}
  return {
    kind: 'collect', target: f.target, concurrency: Math.min(5, Math.max(1, Math.trunc(f.concurrency) || 1)), force,
    ...(f.target === 'manga' && f.pages > 0 ? {pages: clampInt(f.pages, {min: 0, max: MAX_RANKING_PAGES, default: 0})} : {}),
  }
}

export default function OtherActions({onStarted}: { onStarted: (run: ScrapeRun) => void }) {
  const [cronJob, setCronJob] = useState(CRONJOBS[0].name)
  const [target, setTarget] = useState<'anime' | 'manga'>('anime')
  const [pages, setPages] = useState(0)
  const [concurrency, setConcurrency] = useState(1)
  const [busy, setBusy] = useState<{ action: Action, message: string } | null>(null)

  const mutation = useMutation({
    mutationFn: ({action, force}: { action: Action, force: boolean }) =>
      triggerScrape(otherActionRequest(action, {cronJob, target, pages, concurrency}, force)),
    onSuccess: (run) => {
      setBusy(null)
      onStarted(run)
    },
    onError: (err: unknown, {action}) => {
      if (err instanceof ScrapeApiError && err.status === 409) setBusy({action, message: err.message})
    },
  })
  const run = (action: Action, force = false) => {
    setBusy(null)
    mutation.reset()
    mutation.mutate({action, force})
  }
  const error = mutation.error instanceof ScrapeApiError && mutation.error.status !== 409
    ? mutation.error.message
    : mutation.error && !(mutation.error instanceof ScrapeApiError) ? String(mutation.error) : null

  return (
    <Panel title="Other actions">
      <div className="space-y-5">
        <div>
          <label className="field-label" htmlFor="other-cronjob">Scheduled job — run now, exactly as scheduled</label>
          <select id="other-cronjob" className="field w-full" value={cronJob} title={cronJob}
                  onChange={(e) => setCronJob(e.target.value)}>
            {CRONJOBS.map((c) => <option key={c.name} value={c.name} title={c.name}>{c.label}</option>)}
          </select>
          <p className="field-hint">CronJob <span className="num">{cronJob}</span></p>
          <div className="mt-3">
            <Button color={ButtonColor.transparent} showLabel label="Run" disabled={mutation.isLoading} onClick={() => run('cronjob')}/>
          </div>
        </div>
        <div>
          <span className="field-label">Collect links — MyAnimeList only: finds pages to scrape later, scrapes none</span>
          <div className="flex flex-wrap items-center gap-2">
            <select aria-label="Links for" className="field w-32" value={target} onChange={(e) => setTarget(e.target.value as 'anime' | 'manga')}>
              <option value="anime">Anime</option>
              <option value="manga">Manga</option>
            </select>
            {target === 'manga' && (
              <span title="Ranking pages (0 = default)">
                <NumberField id="collect-pages" ariaLabel="Ranking pages (0 = default)" className="field w-24" min={0} max={MAX_RANKING_PAGES}
                             value={pages} fallback={0} onChange={setPages}/>
              </span>
            )}
            <select aria-label="Pages at once" title="Pages at once" className="field w-auto" value={concurrency}
                    onChange={(e) => setConcurrency(parseInt(e.target.value, 10))}>
              {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} at once{n === 1 ? ' (gentlest)' : ''}</option>)}
            </select>
            <Button color={ButtonColor.transparent} showLabel label="Collect" disabled={mutation.isLoading} onClick={() => run('collect')}/>
          </div>
          {target === 'manga' && <p className="field-hint">Ranking pages to walk (0 = the scraper's default).</p>}
        </div>
        {busy && (
          <ErrorBanner severity="warning" message={busy.message.replace(/^a scrape is already running: /, 'Already running: ')}>
            <div className="flex flex-wrap gap-2">
              <Button color={ButtonColor.red} label="Start anyway" showLabel size="xs" onClick={() => run(busy.action, true)}/>
              <Button color={ButtonColor.transparent} label="Never mind" showLabel size="xs" onClick={() => setBusy(null)}/>
            </div>
          </ErrorBanner>
        )}
        {error && <ErrorBanner message={error}/>}
      </div>
    </Panel>
  )
}
