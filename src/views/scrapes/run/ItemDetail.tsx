import React, {useState} from 'react'
import {useQuery} from '@tanstack/react-query'
import {getItem} from '../../../services/api/scrapes'
import Button, {ButtonColor} from '../../../components/Button'
import Chip from '../../../components/Chip'
import Loader from '../../../components/Loader'
import ErrorBanner from '../../../components/ErrorBanner'
import RetryDialog from './RetryDialog'
import {clock, duration, humanError, itemTitle, KIND_LABEL, kindLabel, n, STATE_LABEL, STATE_TONE} from './format'
import {LogLine} from './logLines'

const OUTCOME: Record<string, { label: string, tone: 'green' | 'red' | 'accent' }> = {
  ok: {label: 'ok', tone: 'green'},
  partial: {label: 'partial', tone: 'green'},
  error: {label: 'failed', tone: 'red'},
  running: {label: 'running', tone: 'accent'},
}

// One item, opened under its row: where it sits, each attempt, its own lines.
export default function ItemDetail({name, id, lines, live, onClose}: {
  name: string, id: string, lines: LogLine[], live: boolean, onClose: () => void
}) {
  const [retrying, setRetrying] = useState(false)
  const q = useQuery({queryKey: ['scrape-run', name, 'item', id], queryFn: () => getItem(name, id)})
  const own = lines.filter((l) => l.item === id).slice(-8)

  if (q.isLoading) return <div className="p-5"><Loader size="sm"/></div>
  if (q.isError) return <div className="p-4"><ErrorBanner message="Could not load this item" detail={String((q.error as Error).message)}/></div>
  const {item, path, childrenByKind} = q.data!

  return (
    <div className="px-5 py-4 space-y-4 border-l-2 border-weeb-accent" aria-label={`Details for ${itemTitle(item)}`}>
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <nav aria-label="Path" className="text-xs text-weeb-fg-muted truncate">
            {path.length === 0 ? 'Top level' : path.map((p) => itemTitle(p)).join(' › ')}
          </nav>
          <div className="font-semibold text-weeb-fg mt-0.5 break-words">{itemTitle(item)}</div>
          <a className="link num !text-[11.5px] break-all" href={item.url} target="_blank" rel="noreferrer">{item.url}</a>
        </div>
        <Chip tone={STATE_TONE[item.state]} dot live={item.state === 'running'}>{STATE_LABEL[item.state]}</Chip>
        {item.retryable && (
          <Button color={ButtonColor.transparent} size="xs" showLabel label="Retry this item" onClick={() => setRetrying(true)}/>
        )}
        <Button color={ButtonColor.none} size="xs" showLabel label="Close" onClick={onClose}/>
      </div>

      <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div><dt className="text-weeb-fg-muted">Kind</dt><dd className="text-weeb-fg">{kindLabel(item.kind)}</dd></div>
        <div><dt className="text-weeb-fg-muted">Queued</dt><dd className="num text-weeb-fg">{clock(item.queuedAt)}</dd></div>
        <div><dt className="text-weeb-fg-muted">Attempts</dt><dd className="num text-weeb-fg">{item.attempt} of {item.maxAttempts}</dd></div>
        <div>
          <dt className="text-weeb-fg-muted">Queued below it</dt>
          <dd className="text-weeb-fg">
            {Object.keys(childrenByKind).length === 0
              ? 'nothing'
              : Object.entries(childrenByKind).map(([k, c]) => `${n(c)} ${c === 1 ? kindLabel(k as never).toLowerCase() : (KIND_LABEL[k as keyof typeof KIND_LABEL]?.many ?? k).toLowerCase()}`).join(', ')}
          </dd>
        </div>
      </dl>

      {item.attempts && item.attempts.length > 0 && (
        <div className="overflow-x-auto">
          <table className="data-table !text-xs">
            <thead><tr><th>#</th><th>Worker</th><th>Started</th><th>Took</th><th>Outcome</th><th className="w-full">Error or warnings</th></tr></thead>
            <tbody>
            {item.attempts.map((a) => (
              <tr key={a.n}>
                <td className="num">{a.n}</td>
                <td className="num">{a.worker || '–'}</td>
                <td className="num whitespace-nowrap">{clock(a.startedAt)}</td>
                <td className="num whitespace-nowrap">{a.outcome === 'running' ? '–' : duration(a.ms)}</td>
                <td><Chip size="sm" tone={OUTCOME[a.outcome]?.tone}>{OUTCOME[a.outcome]?.label ?? a.outcome}</Chip></td>
                <td className="text-weeb-fg-secondary break-words" title={a.error}>
                  {a.error ? humanError(a.error, a.errorClass) : a.warnings?.join(' · ')}
                </td>
              </tr>
            ))}
            </tbody>
          </table>
        </div>
      )}

      <div>
        <div className="text-xs text-weeb-fg-muted mb-1">
          Its log lines{own.length ? ` (last ${own.length}; the log below shows only this item while it is selected)` : ''}
        </div>
        <div className="runlog rounded-weeb py-2">
          {own.length === 0 && <div className="runlog-line"><span className="runlog-time"/><span className="runlog-level"/><span className="text-weeb-fg-muted italic">
            {live ? 'No lines for this item in the log yet.' : 'No lines for this item in the part of the log kept here.'}
          </span></div>}
          {own.map((l) => (
            <div key={l.id} className={`runlog-line runlog--${l.level}`}>
              <span className="runlog-time">{l.time}</span>
              <span className="runlog-level">{l.level === 'other' ? '' : l.level.toUpperCase()}</span>
              <span>{l.message}</span>
            </div>
          ))}
        </div>
      </div>
      {retrying && <RetryDialog name={name} ids={[item.id]} onClose={() => setRetrying(false)}/>}
    </div>
  )
}
