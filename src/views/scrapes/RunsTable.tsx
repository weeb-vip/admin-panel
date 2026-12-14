import React, {useEffect, useRef, useState} from 'react'
import {useMutation, useQueryClient} from '@tanstack/react-query'
import {differenceInSeconds, formatDistanceToNowStrict} from 'date-fns'
import {cancelRun, ScrapeRun} from '../../services/api/scrapes'
import {faCloudArrowDown} from '@fortawesome/free-solid-svg-icons'
import Chip from '../../components/Chip'
import EmptyState from '../../components/EmptyState'
import SegBar from './run/SegBar'
import {runStatusText} from './run/format'
import {commandLine} from './StartScrape'

// Item progress under a run's summary: a bar of what finished out of what is
// known, and how many failed.
function ProgressLine({run}: { run: ScrapeRun }) {
  const p = run.progress
  if (!p || p.known === 0) return null
  const finished = p.done + p.failed
  return (
    <div className="flex items-center gap-2 mt-1.5 max-w-[26rem]">
      <div className="flex-1">
        <SegBar thin total={p.known}
                seg={{ok: p.done - p.partial, partial: p.partial, failed: p.failed, running: p.running, retrying: p.retrying}}
                label={`${finished} of ${p.known} items finished`}/>
      </div>
      <span className="num !text-[11px] text-weeb-fg-muted whitespace-nowrap">
        {finished.toLocaleString()} / {p.known.toLocaleString()}
      </span>
      {p.failed > 0 && <span className="text-[11px] text-weeb-red whitespace-nowrap">{p.failed.toLocaleString()} failed</span>}
    </div>
  )
}

function duration(run: ScrapeRun, now: Date): string {
  const end = run.finishedAt ? new Date(run.finishedAt) : now
  const s = Math.max(0, differenceInSeconds(end, new Date(run.createdAt)))
  if (s < 60) return `${s}s`
  if (s < 3600) return `${Math.floor(s / 60)}m ${s % 60}s`
  return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`
}

// Runs one scrape request started stay together, in the place of the
// request's newest run; every other run is a group of one.
const finished = new Set(['succeeded', 'failed', 'cancelled'])

// Whether a just-started request's runs have all finished, so its
// highlight can go.
export function requestFinished(runs: ScrapeRun[], request: string): boolean {
  const group = runs.filter((r) => r.request === request)
  return group.length > 0 && group.every((r) => finished.has(r.status))
}

export function groupRuns(runs: ScrapeRun[]): ScrapeRun[][] {
  const groups: ScrapeRun[][] = []
  const byRequest = new Map<string, ScrapeRun[]>()
  for (const run of runs) {
    if (!run.request) {
      groups.push([run])
      continue
    }
    const group = byRequest.get(run.request)
    if (group) {
      group.push(run)
    } else {
      const g = [run]
      byRequest.set(run.request, g)
      groups.push(g)
    }
  }
  return groups
}

interface Props {
  runs: ScrapeRun[]
  onSelect: (name: string) => void
  // A request just started here: its group is scrolled to and highlighted.
  highlight?: string
}

export default function RunsTable({runs, onSelect, highlight}: Props) {
  const freshRow = useRef<HTMLTableRowElement | null>(null)
  // Scrolled to when the group appears and again as more of its runs come
  // in (the list can show the first before the rest).
  const freshCount = highlight ? runs.filter((r) => r.request === highlight).length : 0
  useEffect(() => {
    if (freshCount > 0) freshRow.current?.scrollIntoView({behavior: 'smooth', block: 'center'})
  }, [freshCount, highlight])
  const queryClient = useQueryClient()
  const [confirming, setConfirming] = useState<string | null>(null)
  const cancel = useMutation({
    mutationFn: cancelRun,
    onSettled: () => {
      setConfirming(null)
      queryClient.invalidateQueries(['scrape-runs'])
    },
  })
  const now = new Date()

  if (runs.length === 0) {
    return <EmptyState icon={faCloudArrowDown} heading="No recent runs" message="Scrapes you start, and scheduled ones, show up here."/>
  }

  return (
    <div className="overflow-x-auto">
    <table className="data-table">
      <thead>
      <tr>
        <th className="hidden sm:table-cell">Status</th>
        <th className="w-full sm:min-w-[12rem]">Scrape</th>
        <th className="hidden xl:table-cell">Started</th>
        <th className="hidden xl:table-cell">Took</th>
        <th className="hidden xl:table-cell">By</th>
        <th><span className="sr-only">Actions</span></th>
      </tr>
      </thead>
      <tbody>
      {groupRuns(runs).map((group) => group.map((run, i) => {
        const active = run.status === 'pending' || run.status === 'running'
        return (
          <React.Fragment key={run.name}>
          {group.length > 1 && i === 0 && (
            <tr className={`run-group-head${run.request === highlight ? ' is-fresh' : ''}`}
                ref={run.request === highlight ? freshRow : undefined}>
              <td colSpan={6}>
                {run.request === highlight ? 'Just started' : 'One request'} · {group.length} runs
                <span className="text-weeb-fg-muted">
                  {' · '}{formatDistanceToNowStrict(new Date(run.createdAt), {addSuffix: true})}
                  {run.triggeredBy ? ` · ${run.triggeredBy}` : ''}
                </span>
              </td>
            </tr>
          )}
          <tr className={`is-clickable align-top${group.length > 1 ? ' run-in-group' : ''}${highlight && run.request === highlight ? ' is-fresh' : ''}`}
              onClick={() => onSelect(run.name)}>
            <td className="hidden sm:table-cell">
              <Chip size="sm" tone={runStatusText(run).tone} dot live={run.status === 'running'}>
                {runStatusText(run).text}
              </Chip>
              {run.reason && <div className="text-xs text-weeb-fg-muted mt-1 max-w-[10rem] break-words">{run.reason}</div>}
            </td>
            {/* max-w-0 lets this column take the leftover width and no more, so
                long summaries and commands truncate instead of widening the table. */}
            <td className="max-w-0">
              {/* On phones the status column is folded into this cell. */}
              <div className="sm:hidden mb-1">
                <Chip size="sm" tone={runStatusText(run).tone} dot live={run.status === 'running'}>
                  {runStatusText(run).text}
                </Chip>
              </div>
              <div className="font-medium truncate" title={run.summary}>{run.summary}</div>
              <ProgressLine run={run}/>
              <div className="num text-weeb-fg-muted !text-[11px] truncate mt-0.5" title={run.command?.join(' ')}>
                {run.command && commandLine(run.command)}
              </div>
              {/* Under 1280px the started / took / by columns fold into one line here. */}
              <div className="xl:hidden num text-weeb-fg-muted !text-[11px] truncate mt-0.5"
                   title={new Date(run.createdAt).toLocaleString()}>
                {formatDistanceToNowStrict(new Date(run.createdAt), {addSuffix: true})}
                {' · '}{duration(run, now)}
                {' · '}{run.scheduled ? 'schedule' : run.triggeredBy}
              </div>
              {run.reason && <div className="sm:hidden text-xs text-weeb-fg-muted mt-1 whitespace-normal">{run.reason}</div>}
            </td>
            <td className="hidden xl:table-cell num text-weeb-fg-secondary whitespace-nowrap" title={new Date(run.createdAt).toLocaleString()}>
              {formatDistanceToNowStrict(new Date(run.createdAt), {addSuffix: true})}
            </td>
            <td className="hidden xl:table-cell num text-weeb-fg-secondary whitespace-nowrap">{duration(run, now)}</td>
            <td className="hidden xl:table-cell text-weeb-fg-secondary whitespace-nowrap">{run.scheduled ? 'schedule' : run.triggeredBy}</td>
            <td className="whitespace-nowrap text-right" onClick={(e) => e.stopPropagation()}>
              <button className="link text-xs mr-3"
                      onClick={() => onSelect(run.name)}>Open
              </button>
              {active && (confirming === run.name ? (
                <>
                  <button className="link link--danger text-xs mr-2"
                          disabled={cancel.isLoading}
                          onClick={() => cancel.mutate(run.name)}>
                    {cancel.isLoading ? 'Cancelling…' : 'Confirm cancel'}
                  </button>
                  <button className="link link--quiet text-xs" onClick={() => setConfirming(null)}>Keep</button>
                </>
              ) : (
                <button className="link link--danger text-xs"
                        onClick={() => setConfirming(run.name)}>Cancel</button>
              ))}
            </td>
          </tr>
          </React.Fragment>
        )
      }))}
      </tbody>
    </table>
    </div>
  )
}
