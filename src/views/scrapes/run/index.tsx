import React, {useState} from 'react'
import {Link, useParams} from 'react-router-dom'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {differenceInSeconds} from 'date-fns'
import {cancelRun, getItem, getRun, getSources, getSummary, ScrapeApiError} from '../../../services/api/scrapes'
import Button, {ButtonColor} from '../../../components/Button'
import Chip from '../../../components/Chip'
import ErrorBanner from '../../../components/ErrorBanner'
import Loader from '../../../components/Loader'
import StatStrip from './StatStrip'
import ProgressChart from './ProgressChart'
import WorkTree from './WorkTree'
import ItemDetail from './ItemDetail'
import RunLog from './RunLog'
import NoItemsNote from './NoItemsNote'
import RetryDialog from './RetryDialog'
import {useRunStream} from './useRunStream'
import {passesText, sourceOfRun} from './runSource'
import {clock, duration, itemTitle, n, runStatusText} from './format'

function CancelButton({name, size = 'sm'}: { name: string, size?: 'xs' | 'sm' }) {
  const queryClient = useQueryClient()
  const [confirming, setConfirming] = useState(false)
  const cancel = useMutation({
    mutationFn: () => cancelRun(name),
    onSettled: () => {
      setConfirming(false)
      queryClient.invalidateQueries(['scrape-run', name])
      queryClient.invalidateQueries(['scrape-runs'])
    },
  })
  if (!confirming) {
    return <Button color={ButtonColor.transparent} size={size} showLabel label="Cancel run" onClick={() => setConfirming(true)}/>
  }
  return (
    <span className="inline-flex items-center gap-2">
      <Button color={ButtonColor.red} size={size} showLabel label="Stop the run" loading={cancel.isLoading}
              onClick={() => cancel.mutate()}/>
      <Button color={ButtonColor.none} size={size} showLabel label="Keep it" onClick={() => setConfirming(false)}/>
    </span>
  )
}

export default function RunPage() {
  const name = useParams().name!
  const stream = useRunStream(name)
  const [selected, setSelected] = useState<{ id: string, from: 'tree' | 'log' } | null>(null)
  const [retrying, setRetrying] = useState(false)

  const run = useQuery({
    queryKey: ['scrape-run', name, 'run'],
    queryFn: () => getRun(name),
    refetchInterval: (data) => (data && (data.status === 'running' || data.status === 'pending') ? 5000 : false),
  })
  const active = run.data?.status === 'running' || run.data?.status === 'pending'
  const summary = useQuery({
    queryKey: ['scrape-run', name, 'summary'],
    queryFn: () => getSummary(name),
    // Progress events refresh it while the log is streaming; this is the
    // fallback when they do not arrive.
    refetchInterval: active ? 10000 : false,
    retry: (count, err) => !(err instanceof ScrapeApiError && err.status === 404) && count < 2,
  })
  // The source registry, for the caption that says what this run's items add.
  const sources = useQuery({queryKey: ['scrape-sources'], queryFn: getSources, staleTime: 5 * 60_000})
  const selectedItem = useQuery({
    queryKey: ['scrape-run', name, 'item', selected?.id],
    queryFn: () => getItem(name, selected!.id),
    enabled: !!selected,
  })

  if (run.isLoading) return <Loader/>
  if (run.isError) {
    const gone = run.error instanceof ScrapeApiError && run.error.status === 404
    return (
      <div className="space-y-4">
        <Link to="/scrapes" className="link text-sm">← Scrapes</Link>
        <ErrorBanner message={gone ? 'No such run' : 'Could not load this run'}
                     detail={gone ? 'Its Job is gone and nothing was recorded about it.' : String((run.error as Error).message)}/>
      </div>
    )
  }
  const r = run.data!
  const s = summary.data
  const progressOff = summary.error instanceof ScrapeApiError && summary.error.status === 404
  const status = runStatusText(r)
  const end = r.finishedAt ? new Date(r.finishedAt) : new Date()
  const took = duration(differenceInSeconds(end, new Date(r.createdAt)) * 1000)
  const failed = s?.counts.failed ?? r.progress?.failed ?? 0
  const pick = (id: string | null, from: 'tree' | 'log' = 'tree') => setSelected(id ? {id, from} : null)
  const source = s ? sourceOfRun(r.kind, s.byKind, sources.data?.sources) : undefined

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start gap-4 max-sm:flex-col max-sm:gap-3">
        <div className="min-w-0 flex-1 max-sm:w-full">
          <nav className="text-sm mb-1" aria-label="Breadcrumb">
            <Link to="/scrapes" className="link">Scrapes</Link>
            <span className="text-weeb-fg-muted"> / </span>
            <span className="num text-weeb-fg-secondary break-all">{r.name}</span>
          </nav>
          <h1 className="page-title break-words">{r.summary || r.name}</h1>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2 text-sm text-weeb-fg-secondary">
            <Chip size="sm" tone={status.tone} dot live={r.status === 'running'}>{status.text}</Chip>
            <span>
              Started <span className="num">{clock(r.createdAt)}</span> by {r.scheduled ? 'the schedule' : r.triggeredBy || 'someone'}
              {' · '}{active ? `running ${took}` : `took ${took}`}
              {s && passesText(s, active) && <span title="The scraper ran more than once in this run (e.g. anime, then manga)"> · {passesText(s, active)}</span>}
            </span>
            {r.pod && <span className="num !text-[12px] text-weeb-fg-muted break-all">pod {r.pod}</span>}
            {s && s.workers > 0 && <span>{s.workers} {s.workers === 1 ? 'worker' : 'workers'}</span>}
            {r.archived && <Chip size="sm">Job cleaned up · recorded</Chip>}
          </div>
          {r.reason && <div className="text-sm text-weeb-fg-muted mt-1">{r.reason}</div>}
        </div>
        <div className="flex flex-wrap gap-2">
          {failed > 0 && !active && (
            <Button color={ButtonColor.blue} showLabel label={`Retry ${n(failed)} failed`} onClick={() => setRetrying(true)}/>
          )}
          {failed > 0 && active && (
            <Button color={ButtonColor.transparent} showLabel label={`Retry ${n(failed)} failed`} onClick={() => setRetrying(true)}/>
          )}
          {active && <CancelButton name={r.name}/>}
        </div>
      </header>

      {progressOff && (
        <ErrorBanner severity="info" message="No item progress for this run"
                     detail="Progress is reported by scrapers that have NATS configured; this run only has its log."/>
      )}
      {summary.isError && !progressOff && (
        <ErrorBanner message="Could not load progress" detail={String((summary.error as Error).message)}/>
      )}
      {s && !s.hasEvents && <NoItemsNote run={r} active={active}/>}

      {s && s.hasEvents && (
        <>
          <StatStrip summary={s} caption={source?.runCaption} running={active}/>
          <ProgressChart summary={s} caption={source?.chartCaption}/>
          <WorkTree name={r.name} counts={s.counts} active={active} live={stream.live} lines={stream.lines}
                    selected={selected?.from === 'tree' ? selected.id : null}
                    onSelect={(id) => pick(id)} caption={source?.workListCaption}/>
        </>
      )}

      {selected?.from === 'log' && (
        <section className="panel overflow-hidden" aria-label="Selected item">
          <ItemDetail name={r.name} id={selected.id} lines={stream.lines} live={stream.live} onClose={() => setSelected(null)}/>
        </section>
      )}

      <RunLog title={r.summary || r.name} pod={r.pod} lines={stream.lines} received={stream.received}
              status={stream.status} live={stream.live}
              item={selected ? {id: selected.id, title: selectedItem.data ? itemTitle(selectedItem.data.item) : selected.id} : null}
              onClearItem={() => setSelected(null)}
              onPickItem={(id) => pick(id, 'log')}
              cancel={active ? <CancelButton name={r.name} size="xs"/> : undefined}/>

      {retrying && <RetryDialog name={r.name} onClose={() => setRetrying(false)}/>}
    </div>
  )
}
