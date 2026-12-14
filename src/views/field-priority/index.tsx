import React, {useCallback, useEffect, useMemo, useState} from 'react'
import {Link} from 'react-router-dom'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome'
import {
  faArrowDown,
  faArrowUp,
  faGripVertical,
  faMagnifyingGlass,
  faPlus,
  faRotateLeft,
  faXmark,
} from '@fortawesome/free-solid-svg-icons'
import PageHeader from '../../components/PageHeader'
import Panel from '../../components/Panel'
import Chip from '../../components/Chip'
import Button, {ButtonColor} from '../../components/Button'
import ErrorBanner from '../../components/ErrorBanner'
import Loader from '../../components/Loader'
import EmptyState from '../../components/EmptyState'
import {
  FieldPrecedence,
  getPrecedence,
  KindPrecedence,
  MediaKind,
  PrecedenceView,
  resetPrecedence,
  savePrecedence,
  searchTitles,
  SourceDef,
  titleName,
  titlePath,
} from '../../services/api/catalog'
import {
  addSource,
  canRemove,
  changedFields,
  describeList,
  Drafts,
  draftsFrom,
  isDraftDefault,
  labelOf,
  moveSource,
  neverWins,
  removeSource,
  runSave,
} from './precedence'
import {useLeaveGuard} from '../../components/UnsavedChanges'

const ordinal = (n: number) => ['1st', '2nd', '3rd'][n - 1] ?? `${n}th`

function Rules({staleAfterDays}: { staleAfterDays: number }) {
  return (
    <Panel title="How a field is chosen" titleId="prio-rules">
      <ul className="prio-rules">
        <li><strong>Locked fields stay.</strong> A field an admin locked on a title is never changed by a merge.</li>
        <li><strong>First with a value wins.</strong> Each merge walks the field's list top to bottom and takes the first
          source that has a value.</li>
        <li><strong>Unlisted sources never win.</strong> A source left out of a field's list is still stored, but never
          supplies that field.</li>
        <li><strong>Nothing is cleared.</strong> When no listed source has a value, the field keeps what it has.</li>
        <li><strong>Old data drops back.</strong> A source whose data on a title is over {staleAfterDays} days old moves
          to the end of every list for that title.</li>
        <li><strong>Cover images</strong> go to the highest resolution any source has, whatever the source.</li>
      </ul>
      <p className="text-xs text-weeb-fg-muted mt-3">
        Changes apply to the next merge of each title; running syncs pick them up within a minute.
      </p>
    </Panel>
  )
}

interface SourceListProps {
  field: FieldPrecedence
  list: string[]
  sources: SourceDef[]
  // disabled while a save is in flight: the buttons sit in a disabled
  // fieldset, and dragging is off.
  disabled: boolean
  onChange: (list: string[], announce: string) => void
}

function SourceList({field, list, sources, disabled, onChange}: SourceListProps) {
  const [dragging, setDragging] = useState<number | null>(null)
  const [over, setOver] = useState<number | null>(null)
  const label = (s: string) => labelOf(sources, s)
  const move = (from: number, to: number) =>
    onChange(moveSource(list, from, to), `${label(list[from])} moved to ${ordinal(to + 1)} for ${field.label}.`)
  const missing = neverWins(sources, list)

  return (
    <div className="prio-sources">
      <ol className="prio-order" aria-label={`${field.label}: source order`}>
        {list.map((s, i) => (
          <li key={s}
              className={`prio-item ${dragging === i ? 'is-dragging' : ''} ${over === i && dragging !== i ? 'is-over' : ''}`}
              draggable={!disabled}
              onDragStart={(e) => {
                if (disabled) return
                setDragging(i)
                e.dataTransfer.effectAllowed = 'move'
                e.dataTransfer.setData('text/plain', s)
              }}
              onDragOver={(e) => {
                e.preventDefault()
                setOver(i)
              }}
              onDragLeave={() => setOver((o) => (o === i ? null : o))}
              onDrop={(e) => {
                e.preventDefault()
                if (dragging != null && !disabled) move(dragging, i)
                setDragging(null)
                setOver(null)
              }}
              onDragEnd={() => {
                setDragging(null)
                setOver(null)
              }}>
            <span className="prio-grip" aria-hidden="true"><FontAwesomeIcon icon={faGripVertical}/></span>
            <span className="prio-rank num" aria-hidden="true">{i + 1}</span>
            <span className="prio-name">{label(s)}</span>
            <span className="prio-actions">
              <button type="button" className="prio-btn" onClick={() => move(i, i - 1)} disabled={i === 0}
                      aria-label={`Move ${label(s)} up for ${field.label}`}>
                <FontAwesomeIcon icon={faArrowUp}/>
              </button>
              <button type="button" className="prio-btn" onClick={() => move(i, i + 1)} disabled={i === list.length - 1}
                      aria-label={`Move ${label(s)} down for ${field.label}`}>
                <FontAwesomeIcon icon={faArrowDown}/>
              </button>
              <button type="button" className="prio-btn" disabled={!canRemove(list)}
                      title={canRemove(list) ? undefined : 'A field needs at least one source'}
                      onClick={() => onChange(removeSource(list, s), `${label(s)} removed from ${field.label}: it never wins it now.`)}
                      aria-label={`Remove ${label(s)} from ${field.label}`}>
                <FontAwesomeIcon icon={faXmark}/>
              </button>
            </span>
          </li>
        ))}
      </ol>
      {missing.length > 0 && (
        <div className="prio-never">
          <span className="prio-never-label">Never wins</span>
          {missing.map((s) => (
            <button key={s.source} type="button" className="prio-add"
                    onClick={() => onChange(addSource(list, s.source), `${s.label} added last for ${field.label}.`)}
                    aria-label={`Add ${s.label} to ${field.label}, last`}>
              <span>{s.label}</span>
              <FontAwesomeIcon icon={faPlus} aria-hidden="true"/>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

interface FieldRowProps {
  field: FieldPrecedence
  draft: string[] | undefined
  sources: SourceDef[]
  disabled: boolean
  onChange: (list: string[], announce: string) => void
}

function FieldRow({field, draft, sources, disabled, onChange}: FieldRowProps) {
  if (field.resolution || !draft) {
    return (
      <li className="prio-row">
        <div className="prio-field">
          <div className="prio-field-label">{field.label}</div>
          <div className="num text-weeb-fg-muted !text-[11px]">{field.column}</div>
        </div>
        <p className="prio-resolution">Highest resolution wins, from any source. No list to order.</p>
      </li>
    )
  }
  const atDefault = isDraftDefault(field, draft)
  const edited = !atDefault
  return (
    <li className="prio-row">
      <div className="prio-field">
        <div className="prio-field-label">{field.label}</div>
        <div className="num text-weeb-fg-muted !text-[11px]">{field.column}</div>
        <div className="prio-field-meta">
          {atDefault
            ? <span className="text-weeb-fg-muted">Default order</span>
            : (
              <button type="button" className="link prio-reset"
                      onClick={() => onChange([...(field.defaultSources ?? [])], `${field.label} back to its default order.`)}>
                <FontAwesomeIcon icon={faRotateLeft} aria-hidden="true"/> Reset to default
              </button>
            )}
          {edited && (
            <span className="text-weeb-fg-muted" title="The default order">
              Default: {describeList(sources, field.defaultSources ?? [])}
            </span>
          )}
          {field.updatedBy && field.updatedBy !== 'seed' && (
            <span className="text-weeb-fg-muted">Last saved by <span className="num">{field.updatedBy}</span></span>
          )}
          {field.ignored && field.ignored.length > 0 && (
            <Chip size="sm" tone="amber" title="Stored but ignored by the merger">ignored: {field.ignored.join(', ')}</Chip>
          )}
        </div>
      </div>
      <SourceList field={field} list={draft} sources={sources} disabled={disabled} onChange={onChange}/>
    </li>
  )
}

function TitleLookup() {
  const [kind, setKind] = useState<MediaKind>('anime')
  const [input, setInput] = useState('')
  const [q, setQ] = useState('')
  useEffect(() => {
    const t = setTimeout(() => setQ(input.trim()), 250)
    return () => clearTimeout(t)
  }, [input])
  const results = useQuery({
    queryKey: ['catalog-search', kind, q],
    queryFn: () => searchTitles(kind, q),
    enabled: q.length >= 2,
  })
  return (
    <Panel title="Check a title" titleId="prio-lookup">
      <p className="text-sm text-weeb-fg-secondary mb-3">
        See where each of a title's fields came from, lock fields and pick another source's value.
      </p>
      <div className="flex flex-wrap gap-2 items-center">
        <div className="flex gap-1.5" role="radiogroup" aria-label="Kind">
          {(['anime', 'work'] as MediaKind[]).map((k) => (
            <Chip key={k} role="radio" ariaChecked={kind === k} selected={kind === k} onClick={() => setKind(k)}>
              {k === 'anime' ? 'Anime' : 'Manga'}
            </Chip>
          ))}
        </div>
        <label className="field-wrap flex-1 min-w-[220px]">
          <span className="sr-only">Title, id or MAL id</span>
          <input className="field" type="search" placeholder="Title, id or MAL id" value={input}
                 onChange={(e) => setInput(e.target.value)}/>
        </label>
      </div>
      {q.length >= 2 && (
        <div className="mt-3">
          {results.isLoading ? <Loader size="sm"/> : results.isError
            ? <ErrorBanner message="Search failed" detail={(results.error as Error).message}/>
            : results.data && results.data.length > 0
              ? (
                <ul className="prio-results">
                  {results.data.map((t) => (
                    <li key={t.id}>
                      <Link to={titlePath(kind, t.id)} className="prio-result">
                        <span className="min-w-0 truncate">{titleName(t)}</span>
                        <span className="num text-weeb-fg-muted shrink-0">{t.malId ? `MAL ${t.malId}` : t.type}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )
              : <EmptyState icon={faMagnifyingGlass} heading="No titles" message={`Nothing matches “${q}”.`}/>}
        </div>
      )}
    </Panel>
  )
}

function KindEditor({kind, onUnsaved}: { kind: KindPrecedence, onUnsaved: (n: number) => void }) {
  const queryClient = useQueryClient()
  const [drafts, setDrafts] = useState<Drafts>(() => draftsFrom(kind))
  const [announce, setAnnounce] = useState('')
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error', text: string } | null>(null)

  // A fresh read (after a save, or another admin's) resets the drafts.
  useEffect(() => setDrafts(draftsFrom(kind)), [kind])

  const changes = useMemo(() => changedFields(kind, drafts), [kind, drafts])
  useEffect(() => onUnsaved(changes.length), [changes.length, onUnsaved])
  const save = useMutation({
    // Fields edited back to their default are reset rather than saved as a
    // copy of today's default list.
    mutationFn: () => runSave(kind, changes, {put: savePrecedence, reset: resetPrecedence}),
    onMutate: () => setFeedback(null),
    onSuccess: (res) => {
      if (res.view) queryClient.setQueryData<PrecedenceView>(['field-precedence'], res.view)
      else queryClient.invalidateQueries({queryKey: ['field-precedence']}) // saved; the read-back failed
      const n = res.changed
      setFeedback({tone: 'success', text: `Saved ${n} ${n === 1 ? 'field' : 'fields'}. The next merge of each title uses the new order.`})
    },
    // A reset after the PUT can fail with the PUT saved: read the lists again.
    onError: (err) => {
      setFeedback({tone: 'error', text: (err as Error).message})
      queryClient.invalidateQueries({queryKey: ['field-precedence']})
    },
  })

  return (
    <>
      <div className="sr-only" aria-live="polite">{announce}</div>
      <Panel padded={false}>
        {/* Nothing is edited while a save is in flight: the drafts it sends
            are the ones on screen. */}
        <fieldset disabled={save.isLoading} aria-busy={save.isLoading} className="prio-fieldset">
          <ul className="prio-list">
            {kind.fields.map((f) => (
              <FieldRow key={f.field} field={f} draft={drafts[f.field]} sources={kind.sources} disabled={save.isLoading}
                        onChange={(list, text) => {
                          if (save.isLoading) return
                          setDrafts((d) => ({...d, [f.field]: list}))
                          setAnnounce(text)
                          setFeedback(null)
                        }}/>
            ))}
          </ul>
        </fieldset>
      </Panel>
      {feedback && (
        <ErrorBanner severity={feedback.tone} message={feedback.text} className="mt-4"/>
      )}
      {changes.length > 0 && (
        <div className="prio-savebar" role="region" aria-label={`Unsaved ${kind.label} changes`}>
          <div className="min-w-0">
            <div className="text-sm font-semibold">
              {changes.length} unsaved {changes.length === 1 ? 'change' : 'changes'} to {kind.label.toLowerCase()} fields
            </div>
            <ul className="prio-diff">
              {changes.map((c) => (
                <li key={c.field}>
                  <span className="font-semibold text-weeb-fg">{c.label}</span>
                  <span className="prio-diff-before">{describeList(kind.sources, c.before)}</span>
                  <span aria-hidden="true" className="text-weeb-fg-muted">→</span>
                  <span className="sr-only">becomes</span>
                  <span className="prio-diff-after">{describeList(kind.sources, c.after)}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="flex gap-2 shrink-0 max-sm:w-full">
            <Button color={ButtonColor.transparent} showLabel label="Discard" className="max-sm:flex-1"
                    onClick={() => setDrafts(draftsFrom(kind))} disabled={save.isLoading}/>
            <Button color={ButtonColor.blue} showLabel label={`Save ${kind.label.toLowerCase()}`} className="max-sm:flex-1"
                    loading={save.isLoading} onClick={() => save.mutate()}/>
          </div>
        </div>
      )}
    </>
  )
}

export default function FieldPriority() {
  const [kind, setKind] = useState<MediaKind>('anime')
  const view = useQuery({queryKey: ['field-precedence'], queryFn: getPrecedence})
  const [unsaved, setUnsaved] = useState<Record<string, number>>({})
  const onUnsaved = useCallback((k: MediaKind, n: number) =>
    setUnsaved((u) => (u[k] === n ? u : {...u, [k]: n})), [])
  const total = Object.values(unsaved).reduce((a, b) => a + b, 0)
  useLeaveGuard(total > 0, `You have ${total} unsaved field priority ${total === 1 ? 'change' : 'changes'}. Leave without saving?`)
  // One per kind the server lists, stable while those kinds stay the same,
  // so KindEditor's effect does not run on every render.
  const kindKeys = (view.data?.kinds ?? []).map((k) => k.kind).join(',')
  const reporters = useMemo(() => Object.fromEntries(
    (kindKeys ? kindKeys.split(',') : []).map((k) => [k, (n: number) => onUnsaved(k as MediaKind, n)]),
  ) as Record<string, (n: number) => void>, [kindKeys, onUnsaved])

  return (
    <div className="flex flex-col gap-6 w-full max-w-5xl pb-28">
      <PageHeader title="Field priority"
                  description="Which source supplies each catalogue field when a title is merged from MyAnimeList, AniList and the other sources."/>
      {view.isLoading && <Loader/>}
      {view.isError && (
        <ErrorBanner message="Could not load the field priority" detail={(view.error as Error).message}
                     onRetry={() => view.refetch()}/>
      )}
      {view.data && (
        <>
          <Rules staleAfterDays={view.data.staleAfterDays}/>
          <div>
            <div className="tabs-underline mb-4" role="tablist" aria-label="Kind">
              {view.data.kinds.map((k) => (
                <button key={k.kind} type="button" role="tab" aria-selected={kind === k.kind}
                        className={`tab-underline ${kind === k.kind ? 'selected' : ''}`}
                        onClick={() => setKind(k.kind)}>
                  {k.label}
                  {(unsaved[k.kind] ?? 0) > 0 && (
                    <span className="prio-tab-count" title={`${unsaved[k.kind]} unsaved`}>
                      {unsaved[k.kind]}<span className="sr-only"> unsaved</span>
                    </span>
                  )}
                </button>
              ))}
            </div>
            {/* Both stay mounted, so switching tabs keeps each kind's unsaved order. */}
            {view.data.kinds.map((k) => (
              <div key={k.kind} hidden={k.kind !== kind} role="tabpanel" aria-label={k.label}>
                <KindEditor kind={k} onUnsaved={reporters[k.kind]}/>
              </div>
            ))}
          </div>
          <TitleLookup/>
        </>
      )}
    </div>
  )
}
