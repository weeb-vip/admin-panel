import React, {useState} from 'react'
import {useMutation, useQueryClient} from '@tanstack/react-query'
import {differenceInSeconds, formatDistanceToNowStrict} from 'date-fns'
import {cancelRun, RunStatus, ScrapeRun} from '../../services/api/scrapes'
import {faCloudArrowDown} from '@fortawesome/free-solid-svg-icons'
import Chip, {ChipTone} from '../../components/Chip'
import EmptyState from '../../components/EmptyState'

// Running is the thing happening now, so it takes the accent and a live dot;
// green and red keep their site meanings of done and failed.
const STATUS_TONE: Record<RunStatus, ChipTone> = {
  pending: 'neutral',
  running: 'accent',
  succeeded: 'green',
  failed: 'red',
}

function duration(run: ScrapeRun, now: Date): string {
  const end = run.finishedAt ? new Date(run.finishedAt) : now
  const s = Math.max(0, differenceInSeconds(end, new Date(run.createdAt)))
  if (s < 60) return `${s}s`
  if (s < 3600) return `${Math.floor(s / 60)}m ${s % 60}s`
  return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`
}

interface Props {
  runs: ScrapeRun[]
  selected: string | null
  onSelect: (name: string) => void
}

export default function RunsTable({runs, selected, onSelect}: Props) {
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
      {runs.map((run) => {
        const active = run.status === 'pending' || run.status === 'running'
        return (
          <tr key={run.name}
              className={`is-clickable align-top ${selected === run.name ? 'is-selected' : ''}`}
              onClick={() => onSelect(run.name)}>
            <td className="hidden sm:table-cell">
              <Chip size="sm" tone={STATUS_TONE[run.status]} dot live={run.status === 'running'}>
                {run.status}
              </Chip>
              {run.reason && <div className="text-xs text-weeb-fg-muted mt-1 max-w-[10rem] break-words">{run.reason}</div>}
            </td>
            {/* max-w-0 lets this column take the leftover width and no more, so
                long summaries and commands truncate instead of widening the table. */}
            <td className="max-w-0">
              {/* On phones the status column is folded into this cell. */}
              <div className="sm:hidden mb-1">
                <Chip size="sm" tone={STATUS_TONE[run.status]} dot live={run.status === 'running'}>
                  {run.status}
                </Chip>
              </div>
              <div className="font-medium truncate" title={run.summary}>{run.summary}</div>
              <div className="num text-weeb-fg-muted !text-[11px] truncate mt-0.5" title={run.command?.join(' ')}>
                {run.command?.join(' ')}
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
                      onClick={() => onSelect(run.name)}>Logs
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
        )
      })}
      </tbody>
    </table>
    </div>
  )
}
