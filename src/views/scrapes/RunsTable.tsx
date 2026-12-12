import React, {useState} from 'react'
import {useMutation, useQueryClient} from '@tanstack/react-query'
import {differenceInSeconds, formatDistanceToNowStrict} from 'date-fns'
import {cancelRun, RunStatus, ScrapeRun} from '../../services/api/scrapes'

const STATUS_STYLE: Record<RunStatus, string> = {
  pending: 'bg-gray-100 text-gray-700',
  running: 'bg-blue-100 text-blue-800',
  succeeded: 'bg-green-100 text-green-800',
  failed: 'bg-red-100 text-red-800',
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
    return <p className="text-sm text-gray-500 p-4">No recent runs.</p>
  }

  return (
    <table className="w-full text-sm">
      <thead>
      <tr className="text-left text-xs text-gray-500 border-b border-gray-200">
        <th className="py-2 pr-3 font-medium">Status</th>
        <th className="py-2 pr-3 font-medium">Scrape</th>
        <th className="py-2 pr-3 font-medium">Started</th>
        <th className="py-2 pr-3 font-medium">Took</th>
        <th className="py-2 pr-3 font-medium">By</th>
        <th className="py-2 font-medium"></th>
      </tr>
      </thead>
      <tbody>
      {runs.map((run) => {
        const active = run.status === 'pending' || run.status === 'running'
        return (
          <tr key={run.name}
              className={`border-b border-gray-100 align-top cursor-pointer ${selected === run.name ? 'bg-blue-50' : 'hover:bg-gray-50'}`}
              onClick={() => onSelect(run.name)}>
            <td className="py-2 pr-3">
              <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_STYLE[run.status]}`}>
                {run.status}
              </span>
              {run.reason && <div className="text-xs text-gray-500 mt-1 max-w-[12rem] break-words">{run.reason}</div>}
            </td>
            <td className="py-2 pr-3">
              <div className="font-medium text-gray-900">{run.summary}</div>
              <div className="text-xs text-gray-500 font-mono truncate max-w-md" title={run.command?.join(' ')}>
                {run.command?.join(' ')}
              </div>
            </td>
            <td className="py-2 pr-3 whitespace-nowrap text-gray-700" title={new Date(run.createdAt).toLocaleString()}>
              {formatDistanceToNowStrict(new Date(run.createdAt), {addSuffix: true})}
            </td>
            <td className="py-2 pr-3 whitespace-nowrap text-gray-700">{duration(run, now)}</td>
            <td className="py-2 pr-3 text-gray-700">{run.scheduled ? 'schedule' : run.triggeredBy}</td>
            <td className="py-2 whitespace-nowrap text-right" onClick={(e) => e.stopPropagation()}>
              <button className="text-blue-600 hover:text-blue-800 text-xs font-medium mr-3"
                      onClick={() => onSelect(run.name)}>Logs
              </button>
              {active && (confirming === run.name ? (
                <>
                  <button className="text-red-700 hover:text-red-900 text-xs font-semibold mr-2"
                          disabled={cancel.isLoading}
                          onClick={() => cancel.mutate(run.name)}>
                    {cancel.isLoading ? 'Cancelling…' : 'Confirm cancel'}
                  </button>
                  <button className="text-gray-500 hover:text-gray-700 text-xs" onClick={() => setConfirming(null)}>Keep</button>
                </>
              ) : (
                <button className="text-red-600 hover:text-red-800 text-xs font-medium"
                        onClick={() => setConfirming(run.name)}>Cancel</button>
              ))}
            </td>
          </tr>
        )
      })}
      </tbody>
    </table>
  )
}
