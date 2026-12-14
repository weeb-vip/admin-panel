import React, {useState} from 'react'
import {Link} from 'react-router-dom'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome'
import {faChevronDown, faLock, faLockOpen, faSliders} from '@fortawesome/free-solid-svg-icons'
import Panel from '../../components/Panel'
import Chip from '../../components/Chip'
import Button, {ButtonColor} from '../../components/Button'
import ErrorBanner from '../../components/ErrorBanner'
import Loader from '../../components/Loader'
import {
  applySourceValue,
  FieldValue,
  getTitleFields,
  MediaKind,
  setFieldLock,
  TitleField,
  TitleView,
} from '../../services/api/catalog'
import {age, candidateNote, canUse, httpUrl, nextPickText} from './fields'

function ValueView({field, value}: { field: TitleField, value: FieldValue | null }) {
  if (!value) return <span className="text-weeb-fg-muted">—</span>
  if (field.type === 'image') {
    const url = httpUrl(value.value)
    if (!url) return <span className="[overflow-wrap:anywhere] text-xs">{String(value.value ?? '')}</span>
    return (
      <span className="flex items-center gap-2 min-w-0">
        <img src={url} alt="" className="fs-thumb" loading="lazy"/>
        <a href={url} target="_blank" rel="noreferrer" className="link link--quiet truncate text-xs">
          {value.width ? `${value.width}px` : 'view full size'}
        </a>
      </span>
    )
  }
  if (field.type === 'work') {
    return <Link to={`/manga/${encodeURIComponent(String(value.value))}`} className="link num">{value.display}</Link>
  }
  if (field.type === 'date' || field.type === 'number') {
    return <span className="num !text-[13px]">{value.display}</span>
  }
  return <span className={field.type === 'longtext' ? 'fs-clamp' : '[overflow-wrap:anywhere]'}>{value.display}</span>
}

interface RowProps {
  kind: MediaKind
  id: string
  field: TitleField
  onView: (view: TitleView, text: string) => void
  onError: (text: string) => void
}

function FieldRow({kind, id, field, onView, onError}: RowProps) {
  const [open, setOpen] = useState(false)
  const panelId = `fs-${field.column}`
  const lock = useMutation({
    mutationFn: () => setFieldLock(kind, id, field.column, !field.locked),
    onSuccess: (view) => onView(view, field.locked
      ? `${field.label} unlocked: the next merge may change it.`
      : `${field.label} locked: merges leave it as it is.`),
    onError: (err) => onError((err as Error).message),
  })
  const use = useMutation({
    mutationFn: (source: string) => applySourceValue(kind, id, field.column, source),
    onSuccess: (view, source) => {
      const label = field.candidates.find((c) => c.source === source)?.label ?? source
      onView(view, `${field.label} set to ${label}'s value and locked.`)
    },
    onError: (err) => onError((err as Error).message),
  })

  return (
    <li className={`fs-row ${open ? 'is-open' : ''}`}>
      <div className="fs-main">
        <div className="fs-label">
          <span className="font-semibold text-weeb-fg">{field.label}</span>
          <span className="num text-weeb-fg-muted !text-[11px]">{field.column}</span>
        </div>
        <div className="fs-value"><ValueView field={field} value={field.current}/></div>
        <div className="fs-source">
          <Chip size="sm" tone={field.sourceAssumed ? 'neutral' : 'accent'}
                title={field.sourceAssumed ? 'No record of who supplied it: values from before the catalogue are taken to be MyAnimeList\'s' : undefined}>
            {field.sourceLabel}{field.sourceAssumed ? ' (assumed)' : ''}
          </Chip>
        </div>
        <div className="fs-controls">
          <button type="button" className={`fs-lock ${field.locked ? 'is-locked' : ''}`} aria-pressed={field.locked}
                  onClick={() => lock.mutate()} disabled={lock.isLoading}
                  title={field.locked && field.lockedBy ? `Locked by ${field.lockedBy}` : undefined}
                  aria-label={`Lock ${field.label}`}>
            <FontAwesomeIcon icon={field.locked ? faLock : faLockOpen} aria-hidden="true"/>
            <span>{field.locked ? 'Locked' : 'Lock'}</span>
          </button>
          <button type="button" className="fs-expand" aria-expanded={open} aria-controls={panelId}
                  onClick={() => setOpen((o) => !o)} aria-label={`${open ? 'Hide' : 'Show'} every source's ${field.label.toLowerCase()}`}>
            <FontAwesomeIcon icon={faChevronDown} aria-hidden="true"/>
          </button>
        </div>
      </div>
      {open && (
        <div id={panelId} className="fs-detail">
          <ol className="fs-cands">
            {field.candidates.map((c) => {
              const note = candidateNote(field, c)
              const usable = canUse(field, c)
              return (
                <li key={c.source} className={`fs-cand ${c.listed ? '' : 'is-unlisted'}`}>
                  <span className="fs-rank num" aria-label={c.rank ? `${c.rank} in order` : 'not in the list'}>
                    {field.resolution ? '' : c.rank || '–'}
                  </span>
                  <div className="fs-cand-source">
                    <span className="font-semibold">{c.label}</span>
                    {c.stale && <Chip size="sm" tone="amber" title="Its data is old: it drops to the end of the list">stale</Chip>}
                    {field.source === c.source && !field.sourceAssumed && <Chip size="sm" tone="accent">in use</Chip>}
                    {c.matchesCurrent && <span className="text-xs text-weeb-green whitespace-nowrap">= current value</span>}
                    {note && <span className="text-xs text-weeb-fg-muted">{note}</span>}
                  </div>
                  <div className="fs-cand-value">
                    <ValueView field={field} value={c.value}/>
                  </div>
                  <div className="fs-cand-action">
                    {c.value && (
                      <Button color={ButtonColor.transparent} showLabel size="xs" label="Use this"
                              disabled={!usable || use.isLoading}
                              loading={use.isLoading && use.variables === c.source}
                              onClick={() => use.mutate(c.source)}/>
                    )}
                  </div>
                </li>
              )
            })}
          </ol>
          <p className="fs-note">
            {field.order && field.order.length > 0 && (
              <>Order for this title: {field.order.map((s) => field.candidates.find((c) => c.source === s)?.label ?? s).join(' → ')}. </>
            )}
            {nextPickText(field)} “Use this” sets the field and locks it.
          </p>
        </div>
      )}
    </li>
  )
}

interface Props {
  kind: MediaKind
  id: string
}

// Per merged field: the value, the source it came from, a lock, and every
// source's value.
export default function FieldsAndSources({kind, id}: Props) {
  const queryClient = useQueryClient()
  const key = ['catalog-title-fields', kind, id]
  const view = useQuery({queryKey: key, queryFn: () => getTitleFields(kind, id)})
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error', text: string } | null>(null)
  const now = new Date()

  return (
    <Panel title="Fields & sources" titleId="fs-title" padded={false}
           actions={<Link to="/field-priority" className="link text-sm"><FontAwesomeIcon icon={faSliders} aria-hidden="true"/> Field priority</Link>}>
      {view.isLoading && <Loader/>}
      {view.isError && (
        <div className="panel-body">
          <ErrorBanner message="Could not load this title's fields" detail={(view.error as Error).message}
                       onRetry={() => view.refetch()}/>
        </div>
      )}
      {view.data && (
        <>
          <div className="fs-sources">
            <span className="text-xs text-weeb-fg-muted">Stored sources</span>
            {view.data.sources.length === 0 && (
              <span className="text-sm text-weeb-fg-secondary">None yet: every value came from MyAnimeList scrapes.</span>
            )}
            {view.data.sources.map((s) => (
              <span key={`${s.source}-${s.sourceId}`} className="fs-src">
                <span className="font-semibold text-weeb-fg">{s.label}</span>
                {httpUrl(s.url)
                  ? <a href={httpUrl(s.url)!} target="_blank" rel="noreferrer" className="link num">{s.sourceId}</a>
                  : <span className="num">{s.sourceId}</span>}
                <span className="text-weeb-fg-muted" title={new Date(s.fetchedAt).toLocaleString()}>fetched {age(s.fetchedAt, now)}</span>
                {s.stale && (
                  <Chip size="sm" tone="amber" title={`Older than ${view.data!.staleAfterDays} days: it drops to the end of every list`}>stale</Chip>
                )}
                {s.unreadable && <Chip size="sm" tone="red">unreadable</Chip>}
              </span>
            ))}
          </div>
          {feedback && (
            <div className="px-5 pt-4 max-sm:px-4">
              <ErrorBanner severity={feedback.tone} message={feedback.text}/>
            </div>
          )}
          <ul className="fs-list" aria-labelledby="fs-title">
            {view.data.fields.map((f) => (
              <FieldRow key={f.column} kind={kind} id={id} field={f}
                        onView={(v, text) => {
                          queryClient.setQueryData(key, v)
                          setFeedback({tone: 'success', text})
                        }}
                        onError={(text) => setFeedback({tone: 'error', text})}/>
            ))}
          </ul>
        </>
      )}
    </Panel>
  )
}
