import React, {useState} from 'react'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {useNavigate} from 'react-router-dom'
import {retryRun, ScrapeApiError} from '../../../services/api/scrapes'
import Modal from '../../../components/Modal'
import Button, {ButtonColor} from '../../../components/Button'
import ErrorBanner from '../../../components/ErrorBanner'
import Loader from '../../../components/Loader'
import {KIND_LABEL, n} from './format'

// The confirm step: what a retry would start, from a dry run, before it does.
export default function RetryDialog({name, ids, onClose}: { name: string, ids?: string[], onClose: () => void }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [busy, setBusy] = useState(false)
  const plan = useQuery({
    queryKey: ['scrape-run', name, 'retry-plan', ids ?? 'all'],
    queryFn: () => retryRun(name, {ids, dryRun: true}).then((r) => r.plan),
    refetchOnWindowFocus: false,
  })
  const start = useMutation({
    mutationFn: (force: boolean) => retryRun(name, {ids, force}),
    onSuccess: (res) => {
      queryClient.invalidateQueries(['scrape-runs'])
      onClose()
      if (res.run) navigate(`/scrapes/${encodeURIComponent(res.run.name)}`)
    },
    onError: (err) => setBusy(err instanceof ScrapeApiError && err.status === 409),
  })

  const p = plan.data
  return (
    <Modal isOpen title={ids?.length === 1 ? 'Retry this item?' : `Retry ${p ? n(p.failed) : ''} failed items?`} closeFn={onClose} size="md">
      {plan.isLoading && <Loader/>}
      {plan.isError && <ErrorBanner message="Could not plan the retry" detail={String((plan.error as Error).message)}/>}
      {p && (
        <div className="space-y-3 text-sm text-weeb-fg-secondary">
          {p.retrying === 0
            ? <p className="m-0">Nothing here can be re-run on its own.</p>
            : <p className="m-0 text-weeb-fg">{p.description}</p>}
          {p.retrying > 0 && (
            <ul className="flex flex-wrap gap-x-4 gap-y-1 m-0 p-0 list-none text-xs">
              {Object.entries(p.byKind).map(([k, c]) => (
                <li key={k}><span className="num text-weeb-fg">{n(c)}</span> {(KIND_LABEL[k as keyof typeof KIND_LABEL]?.[c === 1 ? 'one' : 'many'] ?? k).toLowerCase()}</li>
              ))}
            </ul>
          )}
          {p.skipped && p.skipped.length > 0 && (
            <div className="text-xs">
              <div className="text-weeb-fg-muted mb-1">Left out:</div>
              <ul className="m-0 pl-4 space-y-0.5">
                {p.skipped.slice(0, 6).map((s) => <li key={s.id}><span className="text-weeb-fg">{s.label}</span> — {s.reason}</li>)}
                {p.skipped.length > 6 && <li>and {n(p.skipped.length - 6)} more</li>}
              </ul>
            </div>
          )}
          {p.remaining > 0 && <p className="m-0 text-xs text-weeb-amber">{n(p.remaining)} more are over the 200-per-run limit; retry again after this run.</p>}
          {start.isError && (
            <ErrorBanner severity={busy ? 'warning' : 'error'}
                         message={busy ? 'Another scrape is running' : 'Could not start the retry'}
                         detail={busy ? 'Two scrapes at once share MyAnimeList\'s patience. Start this one anyway?' : String((start.error as Error).message)}/>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button color={ButtonColor.transparent} showLabel label="Not now" onClick={onClose}/>
            {p.retrying > 0 && (
              <Button color={busy ? ButtonColor.red : ButtonColor.blue} showLabel loading={start.isLoading}
                      label={busy ? 'Start anyway' : `Start a run for ${n(p.retrying)} ${p.retrying === 1 ? 'item' : 'items'}`}
                      onClick={() => start.mutate(busy)}/>
            )}
          </div>
        </div>
      )}
    </Modal>
  )
}
