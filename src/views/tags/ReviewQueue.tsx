import React, {useState} from 'react'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {useSearchParams} from 'react-router-dom'
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome'
import {faCircleCheck, faMagnifyingGlass} from '@fortawesome/free-solid-svg-icons'
import Panel from '../../components/Panel'
import Loader from '../../components/Loader'
import ErrorBanner from '../../components/ErrorBanner'
import EmptyState from '../../components/EmptyState'
import Modal from '../../components/Modal'
import Chip from '../../components/Chip'
import Button, {ButtonColor} from '../../components/Button'
import Pagination from '../users/Pagination'
import {retryUnlessDenied} from '../../services/api/admin'
import {
  changeMessage,
  createInput,
  createTagFromSource,
  FormErrors,
  formFromSource,
  ignoreSourceTag,
  listUnmapped,
  listUnmappedSources,
  mapSourceTag,
  sourceLabel,
  TAG_PAGE_SIZE,
  TagAliasChange,
  TagForm,
  UnmappedTag,
  UnmappedTagPage,
  validateTagForm,
  withoutRow,
} from '../../services/api/tags'
import {errorText, formatDay, TagFields, TagPicker, useDebounced} from './shared'

type Action = 'map' | 'create' | 'ignore'

const rowKey = (t: UnmappedTag) => `${t.source}\u0000${t.sourceKey}`

function ExampleTitle({tag}: { tag: UnmappedTag }) {
  if (!tag.example) return <span className="text-weeb-fg-muted">—</span>
  const title = tag.example.title ?? <span className="text-weeb-fg-muted italic">Title removed</span>
  return (
    <span className="block max-w-[18rem] truncate" title={tag.example.title ?? tag.example.id}>
      {tag.example.kind === 'work' && <span className="text-weeb-fg-muted">Manga · </span>}
      {title}
    </span>
  )
}

interface DialogProps {
  tag: UnmappedTag
  onClose: () => void
  onDone: (change: TagAliasChange, created?: boolean) => void
}

function SourceTagSummary({tag}: { tag: UnmappedTag }) {
  return (
    <div className="inset px-4 py-3 mb-5 text-sm">
      <div className="font-semibold text-weeb-fg">{tag.name}</div>
      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-weeb-fg-muted">
        <Chip size="sm">{sourceLabel(tag.source)}</Chip>
        <span className="num">{tag.sourceKey}</span>
        <span>· seen on {tag.seenCount.toLocaleString()} {tag.seenCount === 1 ? 'title' : 'titles'}</span>
      </div>
    </div>
  )
}

function MapDialog({tag, onClose, onDone}: DialogProps) {
  const [slug, setSlug] = useState<string | null>(null)
  const mutation = useMutation({
    mutationFn: () => mapSourceTag(tag.source, tag.sourceKey, slug!),
    onSuccess: (change) => onDone(change),
  })
  return (
    <Modal isOpen title="Map to a tag" closeFn={onClose} size="md">
      <form onSubmit={(e) => {
        e.preventDefault()
        if (slug) mutation.mutate()
      }}>
        <SourceTagSummary tag={tag}/>
        <label className="field-label" htmlFor="map-tag">Tag</label>
        <TagPicker id="map-tag" value={slug} onChange={setSlug} autoFocus/>
        <p className="field-hint">Every title this source gives “{tag.name}” gets the tag.</p>
        {mutation.isError && <ErrorBanner className="mt-4" message={errorText(mutation.error)}/>}
        <div className="flex justify-end gap-2 mt-6">
          <Button color={ButtonColor.transparent} showLabel label="Cancel" onClick={onClose}/>
          <Button color={ButtonColor.blue} showLabel type="submit" label="Map" loading={mutation.isLoading}
                  disabled={!slug || mutation.isLoading} onClick={() => undefined}/>
        </div>
      </form>
    </Modal>
  )
}

function CreateDialog({tag, onClose, onDone}: DialogProps) {
  const [form, setForm] = useState<TagForm>(() => formFromSource(tag))
  const [errors, setErrors] = useState<FormErrors>({})
  const mutation = useMutation({
    mutationFn: () => createTagFromSource(tag.source, tag.sourceKey, createInput(form)),
    onSuccess: (change) => onDone(change, true),
  })
  const submit = () => {
    const found = validateTagForm(form)
    setErrors(found)
    if (Object.keys(found).length === 0) mutation.mutate()
  }
  return (
    <Modal isOpen title="Create a tag" closeFn={onClose} size="lg">
      <form onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}>
        <SourceTagSummary tag={tag}/>
        <TagFields idPrefix="create" form={form} errors={errors} autoFocus onChange={(next) => {
          setForm(next)
          if (Object.keys(errors).length) setErrors(validateTagForm(next))
        }}/>
        {mutation.isError && <ErrorBanner className="mt-4" message={errorText(mutation.error)}/>}
        <div className="flex justify-end gap-2 mt-6">
          <Button color={ButtonColor.transparent} showLabel label="Cancel" onClick={onClose}/>
          <Button color={ButtonColor.blue} showLabel type="submit" label="Create and map" loading={mutation.isLoading}
                  disabled={mutation.isLoading} onClick={() => undefined}/>
        </div>
      </form>
    </Modal>
  )
}

function IgnoreDialog({tag, onClose, onDone}: DialogProps) {
  const [note, setNote] = useState('')
  const mutation = useMutation({
    mutationFn: () => ignoreSourceTag(tag.source, tag.sourceKey, note),
    onSuccess: (change) => onDone(change),
  })
  return (
    <Modal isOpen title="Ignore this tag" closeFn={onClose} size="md">
      <form onSubmit={(e) => {
        e.preventDefault()
        mutation.mutate()
      }}>
        <SourceTagSummary tag={tag}/>
        <label className="field-label" htmlFor="ignore-note">Note <span className="text-weeb-fg-muted font-normal">(optional)</span></label>
        <textarea id="ignore-note" className="field" rows={2} value={note} autoFocus
                  placeholder="Why, e.g. an award badge rather than a tag" onChange={(e) => setNote(e.target.value)}/>
        <p className="field-hint">It leaves the queue and no title gets a tag from it. You can map it later from its tag's aliases.</p>
        {mutation.isError && <ErrorBanner className="mt-4" message={errorText(mutation.error)}/>}
        <div className="flex justify-end gap-2 mt-6">
          <Button color={ButtonColor.transparent} showLabel label="Cancel" onClick={onClose}/>
          <Button color={ButtonColor.red} showLabel type="submit" label="Ignore" loading={mutation.isLoading}
                  disabled={mutation.isLoading} onClick={() => undefined}/>
        </div>
      </form>
    </Modal>
  )
}

const DIALOGS: Record<Action, (props: DialogProps) => JSX.Element> = {
  map: MapDialog,
  create: CreateDialog,
  ignore: IgnoreDialog,
}

export default function ReviewQueue() {
  const queryClient = useQueryClient()
  const [params, setParams] = useSearchParams()
  const source = params.get('source') ?? ''
  const q = params.get('q') ?? ''
  const page = Math.max(1, parseInt(params.get('page') ?? '1', 10) || 1)
  const [input, setInput] = useState(q)
  const search = useDebounced(input.trim(), 300)
  const [open, setOpen] = useState<{ action: Action, tag: UnmappedTag } | null>(null)
  const [done, setDone] = useState<string | null>(null)

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    if (key !== 'page') next.delete('page')
    setParams(next, {replace: key !== 'page'})
  }

  React.useEffect(() => {
    if (search !== q) setParam('q', search)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search])

  const queryKey = ['unmapped-tags', source, q, page]
  const queue = useQuery({
    queryKey,
    queryFn: () => listUnmapped(source, q, page),
    keepPreviousData: true,
    retry: retryUnlessDenied,
  })
  const sources = useQuery({
    queryKey: ['unmapped-tag-sources'],
    queryFn: listUnmappedSources,
    retry: retryUnlessDenied,
  })

  const onDone = (change: TagAliasChange, created = false) => {
    if (!open) return
    const row = open.tag
    setOpen(null)
    setDone(changeMessage(change, row.name, created))
    // Take the row away now; the refetch brings the next one up.
    queryClient.setQueryData<UnmappedTagPage>(queryKey, (prev) => withoutRow(prev, row))
    queryClient.invalidateQueries(['unmapped-tags'])
    queryClient.invalidateQueries(['unmapped-tag-sources'])
    queryClient.invalidateQueries(['taxonomy-tags'])
    queryClient.invalidateQueries(['taxonomy-tag'])
  }

  const data = queue.isError ? undefined : queue.data
  const stale = queue.isPreviousData
  const pages = data ? Math.max(1, Math.ceil(data.total / (data.perPage || TAG_PAGE_SIZE))) : 1
  const Dialog = open ? DIALOGS[open.action] : null
  const filtered = !!(q || source)

  return (
    <>
      {done && (
        <ErrorBanner className="mb-4" severity="success" message={done}>
          <button type="button" className="text-xs underline" onClick={() => setDone(null)}>Dismiss</button>
        </ErrorBanner>
      )}

      <Panel
        padded={false}
        className="overflow-hidden"
        title={<>Unmapped source tags{data && <span className="chip chip--sm chip--mono ml-2 align-middle">{data.total.toLocaleString()}</span>}</>}
        actions={
          <div className="flex flex-wrap items-end gap-2 max-sm:w-full">
            {queue.isFetching && !queue.isLoading && <Loader size="sm" block={false} label="Updating…"/>}
            <div>
              <label htmlFor="queue-source" className="sr-only">Source</label>
              <select id="queue-source" className="field field--sm" value={source}
                      onChange={(e) => setParam('source', e.target.value)}>
                <option value="">All sources</option>
                {(sources.data ?? []).concat(source && !sources.data?.includes(source) ? [source] : [])
                  .map((s) => <option key={s} value={s}>{sourceLabel(s)}</option>)}
              </select>
            </div>
            <div className="field-wrap w-full sm:w-64">
              <label htmlFor="queue-search" className="sr-only">Search source tags</label>
              <FontAwesomeIcon icon={faMagnifyingGlass} className="field-icon" aria-hidden="true"/>
              <input id="queue-search" type="search" value={input} onChange={(e) => setInput(e.target.value)}
                     placeholder="Search name or key" autoComplete="off" className="field field--sm has-icon"/>
            </div>
          </div>
        }
      >
        {queue.isLoading && <Loader/>}
        {queue.isError && (
          <div className="p-4">
            <ErrorBanner message="Could not load the review queue" detail={errorText(queue.error)}
                         onRetry={() => queue.refetch()}/>
          </div>
        )}
        {data && data.items.length === 0 && !stale && (
          <EmptyState icon={faCircleCheck}
                      heading={filtered ? 'No matches' : 'Nothing to review'}
                      message={filtered
                        ? 'No unmapped source tags match these filters.'
                        : 'Every tag the sources use is mapped or ignored. New ones show up here as scrapes find them.'}/>
        )}
        {data && data.items.length > 0 && (
          <>
            <div className={`overflow-x-auto transition-opacity ${stale ? 'opacity-60' : ''}`} aria-busy={stale}>
              <table className="data-table">
                <thead>
                <tr>
                  <th scope="col">Source tag</th>
                  <th scope="col" className="hidden md:table-cell">Key</th>
                  <th scope="col" className="text-right">Seen</th>
                  <th scope="col" className="hidden lg:table-cell">Example title</th>
                  <th scope="col" className="hidden xl:table-cell">First seen</th>
                  <th scope="col" className="hidden sm:table-cell">Last seen</th>
                  <th scope="col"><span className="sr-only">Actions</span></th>
                </tr>
                </thead>
                <tbody>
                {data.items.map((t) => (
                  <tr key={rowKey(t)}>
                    <td>
                      <div className="font-medium text-weeb-fg [overflow-wrap:anywhere]">{t.name}</div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                        <Chip size="sm">{sourceLabel(t.source)}</Chip>
                        <span className="num !text-[11px] text-weeb-fg-muted md:hidden">{t.sourceKey}</span>
                      </div>
                    </td>
                    <td className="num text-weeb-fg-secondary whitespace-nowrap hidden md:table-cell">{t.sourceKey}</td>
                    <td className="num text-right whitespace-nowrap">{t.seenCount.toLocaleString()}</td>
                    <td className="text-weeb-fg-secondary hidden lg:table-cell"><ExampleTitle tag={t}/></td>
                    <td className="num whitespace-nowrap text-weeb-fg-secondary hidden xl:table-cell"
                        title={formatDay(t.firstSeen, true)}>{formatDay(t.firstSeen)}</td>
                    <td className="num whitespace-nowrap text-weeb-fg-secondary hidden sm:table-cell"
                        title={formatDay(t.lastSeen, true)}>{formatDay(t.lastSeen)}</td>
                    <td>
                      <div className="flex flex-wrap lg:flex-nowrap justify-end gap-1.5">
                        <Button color={ButtonColor.blue} showLabel size="xs" label="Map to…"
                                onClick={() => setOpen({action: 'map', tag: t})}/>
                        <Button color={ButtonColor.transparent} showLabel size="xs" label="Create tag…"
                                onClick={() => setOpen({action: 'create', tag: t})}/>
                        <Button color={ButtonColor.none} showLabel size="xs" label="Ignore"
                                onClick={() => setOpen({action: 'ignore', tag: t})}/>
                      </div>
                    </td>
                  </tr>
                ))}
                </tbody>
              </table>
            </div>
            <Pagination page={data.page || page} pages={pages} total={data.total} limit={data.perPage || TAG_PAGE_SIZE}
                        shown={data.items.length} onPage={(p) => setParam('page', p > 1 ? String(p) : '')}/>
          </>
        )}
      </Panel>

      {open && Dialog && (
        <Dialog key={rowKey(open.tag)} tag={open.tag} onClose={() => setOpen(null)} onDone={onDone}/>
      )}
    </>
  )
}
