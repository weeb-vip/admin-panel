import React, {useEffect, useMemo, useState} from 'react'
import {useMutation, useQuery} from '@tanstack/react-query'
import Button, {ButtonColor} from '../../components/Button'
import Panel from '../../components/Panel'
import Loader from '../../components/Loader'
import ErrorBanner from '../../components/ErrorBanner'
import {
  getSources,
  PlannedRun,
  previewRequest,
  RequestResult,
  ScrapeApiError,
  ScrapeRequest,
  SourceCatalog,
  startRequest,
} from '../../services/api/scrapes'
import RequestForm from './RequestForm'
import {buildScrapeRequest, initialState, liveSources, RequestFormState, seedValues, startLabel} from './scrapeRequest'

// "Start a scrape" and "What this starts": the form, drawn from the source
// registry, and the server's plan for it (summary and command per run), so
// the panel never builds a command itself.

// The command as a person would type it: without the init wrapper, and a
// shell script (several steps in one run) as the script itself.
export function commandLine(command: string[]): string {
  const c = command[0] === '/sbin/tini' && command[1] === '--' ? command.slice(2) : command
  return c[0] === '/bin/sh' && c[1] === '-c' && c.length === 3 ? c[2] : c.join(' ')
}

// The plan asked for is not the request's: still waiting for the debounce.
export function planIsStale(request: ScrapeRequest, planned: ScrapeRequest): boolean {
  return JSON.stringify(request) !== JSON.stringify(planned)
}

// Whether a failed preview should hold Start back: only when the server
// refused the request (4xx), which Start would get too. A network error or
// a 5xx says nothing about the request, so Start can still try.
export function previewBlocksStart(err: unknown): boolean {
  return err instanceof ScrapeApiError && err.status >= 400 && err.status < 500
}

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

export function PlanList({runs, error, loading, onRetry}: {
  runs: PlannedRun[] | undefined
  error: string | null
  loading: boolean
  onRetry?: () => void
}) {
  if (error) {
    return (
      <p className="m-0 text-sm text-weeb-amber">
        {error}
        {onRetry && <>{' '}<button type="button" className="p-0 bg-transparent border-0 underline text-weeb-accent hover:text-weeb-accent-hover cursor-pointer" onClick={onRetry}>Retry preview</button></>}
      </p>
    )
  }
  if (!runs) return loading ? <Loader size="sm" block={false}/> : null
  if (runs.length === 0) return <p className="m-0 text-sm text-weeb-fg-muted">Nothing yet — tick a source.</p>
  return (
    <ul className="m-0 p-0 list-none space-y-2.5">
      {runs.map((r) => (
        <li key={r.source} className="inset px-3.5 py-3 space-y-1.5">
          <div className="font-medium text-weeb-fg">{r.summary}</div>
          {r.error
            ? <div className="text-[13px] text-weeb-amber">{r.error}</div>
            : <code className="block num !text-[12px] text-weeb-fg-secondary whitespace-pre-wrap break-words">{commandLine(r.command || [])}</code>}
          {r.note && <div className="text-[13px] text-weeb-fg-muted">{r.note}</div>}
        </li>
      ))}
    </ul>
  )
}

function Form({catalog, onStarted, otherActions}: {
  catalog: SourceCatalog
  onStarted: (result: RequestResult) => void
  otherActions?: React.ReactNode
}) {
  const [state, setState] = useState<RequestFormState>(() => initialState(catalog))
  const [busy, setBusy] = useState<string | null>(null)
  const [started, setStarted] = useState<number | null>(null)
  const request = useMemo(() => buildScrapeRequest(catalog, state), [catalog, state])
  const n = request.sources.length
  const planned = useDebounced(request, 250)

  const plan = useQuery({
    queryKey: ['scrape-plan', planned],
    queryFn: () => previewRequest(planned),
    enabled: planned.sources.length > 0,
    keepPreviousData: true,
    refetchOnWindowFocus: false,
    retry: 1,
  })

  const mutation = useMutation({
    mutationFn: (force: boolean) => startRequest(buildScrapeRequest(catalog, state, force)),
    onSuccess: (result) => {
      setBusy(null)
      setStarted(result.runs.length)
      onStarted(result)
    },
    onError: (err: unknown) => {
      if (err instanceof ScrapeApiError && err.status === 409) setBusy(err.message)
    },
  })
  const start = (force: boolean) => {
    setBusy(null)
    mutation.reset()
    mutation.mutate(force)
  }
  const change = (next: RequestFormState) => {
    setState(seedValues(catalog, next))
    setBusy(null)
    setStarted(null)
    mutation.reset()
  }
  const error = mutation.error instanceof ScrapeApiError && mutation.error.status !== 409
    ? mutation.error.message
    : mutation.error && !(mutation.error instanceof ScrapeApiError) ? String(mutation.error) : null
  // Start waits for the plan of exactly this request: the button never
  // starts something other than what "What this starts" shows.
  const stale = planIsStale(request, planned) || plan.isPreviousData
  const planFailed = n > 0 && !stale && plan.isError
  const planError = planFailed
    ? previewBlocksStart(plan.error)
      ? (plan.error as Error).message
      : 'Could not load the preview; Start still works.'
    : null
  // A run the server could not plan (a missing CronJob): the request
  // would be refused for it.
  const runError = !stale && plan.data?.some((r) => r.error)
  const blocked = (planFailed && previewBlocksStart(plan.error)) || !!runError
  const exclusive = liveSources(catalog, state).filter((s) => s.exclusive).map((s) => s.label)

  const footer = (
    <div className="space-y-4">
      {busy && (
        <ErrorBanner severity="warning" message={busy.replace(/^a scrape is already running: /, 'Already running: ')}
                     detail="Two runs from one source at once share its rate limit, so both go slower.">
          <div className="flex flex-wrap gap-2">
            <Button color={ButtonColor.red} label="Start anyway" showLabel size="xs" onClick={() => start(true)}/>
            <Button color={ButtonColor.transparent} label="Never mind" showLabel size="xs" onClick={() => setBusy(null)}/>
          </div>
        </ErrorBanner>
      )}
      {error && <ErrorBanner message={error}/>}
      <div className="flex flex-wrap items-center gap-4">
        <Button color={ButtonColor.blue} showLabel size="md"
                label={mutation.isLoading ? 'Starting…' : startLabel(n)}
                disabled={n === 0 || stale || mutation.isLoading || !!busy || blocked} onClick={() => start(false)}/>
        {blocked && planError && <span className="text-sm text-weeb-amber">{planError}</span>}
        {started !== null && !planError && (
          <span className="text-sm text-weeb-green" role="status">
            Started {started === 1 ? '1 run' : `${started} runs`} — see Recent runs
          </span>
        )}
      </div>
    </div>
  )

  return (
    <div className="flex flex-wrap gap-6 items-start">
      <Panel title="Start a scrape" padded={false} className="flex-[999_1_560px] min-w-0">
        <RequestForm catalog={catalog} state={state} onChange={change} footer={footer}/>
      </Panel>
      <div className="flex-[1_1_340px] min-w-0 space-y-6">
        <Panel title="What this starts"
               actions={plan.isFetching ? <Loader size="sm" block={false}/> : undefined}>
          <div className="space-y-3">
            <PlanList runs={n === 0 ? [] : plan.data} error={planError} loading={plan.isLoading || (stale && !plan.data)}
                      onRetry={planFailed ? () => { void plan.refetch() } : undefined}/>
            <p className="m-0 text-[13px] text-weeb-fg-muted leading-relaxed">
              One run per source, grouped as one request in Recent runs.
              {exclusive.length > 0 && ` ${exclusive.join(' and ')} still ${exclusive.length === 1 ? 'runs' : 'run'} one scrape at a time.`}
              {' '}Every other source runs one at a time per source{exclusive.length > 0 ? ` and doesn't wait for ${exclusive.join(' or ')}` : ''}.
            </p>
          </div>
        </Panel>
        {otherActions}
      </div>
    </div>
  )
}

export default function StartScrape({onStarted, otherActions}: {
  onStarted: (result: RequestResult) => void
  otherActions?: React.ReactNode
}) {
  const sources = useQuery({queryKey: ['scrape-sources'], queryFn: getSources, staleTime: 5 * 60_000})
  if (sources.isLoading) return <Panel title="Start a scrape"><Loader/></Panel>
  if (sources.isError || !sources.data) {
    return (
      <Panel title="Start a scrape">
        <ErrorBanner message="Could not load the scrape sources" detail={String((sources.error as Error)?.message || '')}/>
      </Panel>
    )
  }
  return (
<Form catalog={sources.data} onStarted={onStarted} otherActions={otherActions}/>
  )
}
