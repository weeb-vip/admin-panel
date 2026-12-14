import React, {useEffect, useState} from 'react'
import {useSearchParams} from 'react-router-dom'
import {useInfiniteQuery} from '@tanstack/react-query'
import {faListCheck} from '@fortawesome/free-solid-svg-icons'
import {
  Counts, ItemSort, listItems, ScrapeItem, StateFilter,
} from '../../../services/api/scrapes'
import Chip from '../../../components/Chip'
import EmptyState from '../../../components/EmptyState'
import Loader from '../../../components/Loader'
import SegBar from './SegBar'
import ItemDetail from './ItemDetail'
import NowScraping from './NowScraping'
import {duration, humanError, humanWarning, itemTitle, kindLabel, n, STATE_LABEL, STATE_TONE} from './format'
import {LogLine} from './logLines'

const FILTERS: { id: StateFilter, label: string, count?: (c: Counts) => number }[] = [
  {id: 'all', label: 'All', count: (c) => c.known},
  {id: 'problems', label: 'Problems', count: (c) => c.failed + c.retrying + c.partial},
  {id: 'failed', label: 'Failed', count: (c) => c.failed},
  {id: 'running', label: 'Running', count: (c) => c.running},
  {id: 'queued', label: 'Up next', count: (c) => c.queued + c.retrying},
  {id: 'done', label: 'Done', count: (c) => c.done},
]

const SORTS: { id: ItemSort, label: string }[] = [
  {id: 'active', label: 'Active first'},
  {id: 'problems', label: 'Problems first'},
  {id: 'finished', label: 'Recently finished'},
  {id: 'slowest', label: 'Slowest'},
  {id: 'queue', label: 'Queue order'},
  {id: 'recent', label: 'Newest queued'},
  {id: 'az', label: 'A to Z'},
]
const DEFAULT_SORT: ItemSort = 'active'
const isSort = (v: string | null): v is ItemSort => SORTS.some((s) => s.id === v)

// How many rows a level shows before "Show N more".
const pageSize = (depth: number) => (depth === 0 ? 50 : depth === 1 ? 20 : 12)

interface TreeState {
  name: string
  state: StateFilter
  q: string
  sort: ItemSort
  filtered: boolean
  // Explicit opens and closes; anything not in here follows the defaults.
  open: Record<string, boolean>
  openProblems: boolean
  collapsed: boolean
  toggle: (id: string, open: boolean) => void
  selected: string | null
  // The selection was made in the Now scraping strip, which shows its detail.
  selectedInStrip: boolean
  onSelect: (id: string | null) => void
  live: boolean
  lines: LogLine[]
}

const problemsBelow = (it: ScrapeItem) => (it.below ? it.below.failed + it.below.retrying : 0)

function isOpen(it: ScrapeItem, t: TreeState, onlyRoot: boolean): boolean {
  if (it.children === 0) return false
  if (t.open[it.id] !== undefined) return t.open[it.id]
  if (t.filtered) return (it.below?.matching ?? 0) > 0
  if (t.openProblems) return problemsBelow(it) > 0
  return onlyRoot && !t.collapsed
}

function timeCell(it: ScrapeItem, now: number): string {
  switch (it.state) {
    case 'queued':
    case 'retrying':
      return it.queuePosition ? `#${n(it.queuePosition)} in queue` : 'queued'
    case 'running':
      return it.startedAt ? `${duration(now - new Date(it.startedAt).getTime())} so far` : 'running'
    default:
      return it.durationMs ? duration(it.durationMs) : ''
  }
}

function Row({it, depth, t, onlyRoot}: { it: ScrapeItem, depth: number, t: TreeState, onlyRoot: boolean }) {
  const open = isOpen(it, t, onlyRoot)
  const title = itemTitle(it)
  const below = it.below
  const reason = it.error ? humanError(it.error, it.errorClass) : it.state === 'partial' ? humanWarning(it.warnings?.[0]) : ''
  const selected = t.selected === it.id
  const dim = t.filtered && it.matches === false
  return (
    <>
      <tr className={`${depth === 0 ? 'tree-top' : ''} ${selected ? 'is-selected' : ''}`}>
        <td className="max-w-0">
          <div className="flex items-center gap-2" style={{paddingLeft: depth * 22}}>
            {it.children > 0
              ? (
                <button type="button" className="tree-toggle" aria-expanded={open}
                        aria-label={`${open ? 'Collapse' : 'Expand'} ${title}`}
                        onClick={() => t.toggle(it.id, !open)}>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"
                       strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d={open ? 'M6 9l6 6 6-6' : 'M9 6l6 6-6 6'}/>
                  </svg>
                </button>
              )
              : <span className="w-6 flex-none" aria-hidden="true"/>}
            <div className="min-w-0">
              <button type="button" className={`block max-w-full truncate text-left font-medium hover:text-weeb-accent-text ${dim ? 'text-weeb-fg-muted' : 'text-weeb-fg'}`}
                      title={`${title} — ${it.url}`} aria-expanded={selected}
                      onClick={() => t.onSelect(selected ? null : it.id)}>
                {title}
              </button>
              <div className="text-[11.5px] text-weeb-fg-muted truncate">
                {kindLabel(it.kind)}
                {(it.kind === 'cast' || it.kind === 'episodes') && it.label ? ` · ${it.label}` : ''}
              </div>
              {/* On phones the status, what is below and the time fold in here. */}
              <div className="sm:hidden mt-1 space-y-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <Chip size="sm" tone={STATE_TONE[it.state]} dot live={it.state === 'running'}>{STATE_LABEL[it.state]}</Chip>
                  <span className="num !text-[11px] text-weeb-fg-muted">
                    {it.attempt > 1 ? `attempt ${it.attempt} of ${it.maxAttempts} · ` : ''}{timeCell(it, Date.now())}
                  </span>
                </div>
                {reason && <div className="text-[11.5px] text-weeb-fg-secondary whitespace-normal">{reason}</div>}
                {below && below.total > 0 && (
                  <div className="flex items-center gap-2">
                    <div className="flex-1">
                      <SegBar thin total={below.total}
                              seg={{ok: below.ok, partial: below.partial, failed: below.failed, running: below.running, retrying: below.retrying}}
                              label={`${below.finished} of ${below.total} below finished`}/>
                    </div>
                    <span className="num !text-[11px] text-weeb-fg-muted whitespace-nowrap">
                      {n(below.finished)} / {n(below.total)}{below.failed > 0 ? ` · ${n(below.failed)} failed` : ''}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </td>
        <td className="max-sm:hidden">
          <Chip size="sm" tone={STATE_TONE[it.state]} dot live={it.state === 'running'}>{STATE_LABEL[it.state]}</Chip>
          {reason && <div className="text-[11.5px] text-weeb-fg-secondary mt-1 line-clamp-2" title={it.error || it.warnings?.join('\n') || reason}>{reason}</div>}
        </td>
        <td className="max-sm:hidden">
          {below && below.total > 0 && (
            <>
              <div className="flex items-center gap-2">
                <div className="flex-1 min-w-[4rem]">
                  <SegBar thin total={below.total}
                          seg={{ok: below.ok, partial: below.partial, failed: below.failed, running: below.running, retrying: below.retrying}}
                          label={`${below.finished} of ${below.total} below finished`}/>
                </div>
                <span className="num text-weeb-fg-secondary !text-[12px] whitespace-nowrap">{n(below.finished)} / {n(below.total)}</span>
              </div>
              {below.failed > 0 && <div className="text-[11.5px] text-weeb-red mt-0.5">{n(below.failed)} failed below</div>}
              {below.failed === 0 && below.retrying > 0 && <div className="text-[11.5px] text-weeb-amber mt-0.5">{n(below.retrying)} retrying below</div>}
            </>
          )}
        </td>
        <td className="num text-weeb-fg-secondary whitespace-nowrap max-md:hidden">
          {it.attempt > 0 ? `${it.attempt} of ${it.maxAttempts}` : `– of ${it.maxAttempts}`}
        </td>
        <td className="num text-weeb-fg-secondary whitespace-nowrap max-md:hidden">{timeCell(it, Date.now())}</td>
      </tr>
      {selected && !t.selectedInStrip && (
        <tr className="tree-detail">
          <td colSpan={5} className="!p-0">
            <ItemDetail name={t.name} id={it.id} lines={t.lines} live={t.live} onClose={() => t.onSelect(null)}/>
          </td>
        </tr>
      )}
      {open && <Level parent={it.id} depth={depth + 1} t={t}/>}
    </>
  )
}

function Level({parent, depth, t}: { parent: string, depth: number, t: TreeState }) {
  const limit = pageSize(depth)
  const query = useInfiniteQuery({
    queryKey: ['scrape-run', t.name, 'items', parent, t.state, t.q, t.sort],
    queryFn: ({pageParam}) => listItems(t.name, {
      parent, state: t.state === 'all' ? undefined : t.state, q: t.q || undefined, sort: t.sort, cursor: pageParam, limit,
    }),
    getNextPageParam: (last) => last.nextCursor || undefined,
    keepPreviousData: true,
  })
  const pad = {paddingLeft: depth * 22 + 32}
  if (query.isLoading) {
    return <tr><td colSpan={5}><div style={pad}><Loader size="sm" block={false}/></div></td></tr>
  }
  if (query.isError) {
    return <tr><td colSpan={5}><div style={pad} className="text-sm text-weeb-red">Could not load these items: {String((query.error as Error).message)}</div></td></tr>
  }
  const pages = query.data?.pages ?? []
  const items = pages.flatMap((p) => p.items)
  const total = pages[0]?.total ?? 0
  const hidden = total - items.length
  if (depth === 0 && items.length === 0) {
    return (
      <tr><td colSpan={5}>
        <EmptyState icon={faListCheck} heading={t.filtered ? 'Nothing matches' : 'No items yet'}
                    message={t.filtered ? 'No item in this run matches the filter or search.' : 'Items show up here as the scraper queues them.'}/>
      </td></tr>
    )
  }
  return (
    <>
      {items.map((it) => <Row key={it.id} it={it} depth={depth} t={t} onlyRoot={depth === 0 && total === 1}/>)}
      {hidden > 0 && (
        <tr>
          <td colSpan={5}>
            <div style={pad}>
              <Chip size="sm" onClick={() => query.fetchNextPage()}>
                {query.isFetchingNextPage ? 'Loading…' : `Show ${n(Math.min(limit, hidden))} more · ${n(hidden)} hidden`}
              </Chip>
            </div>
          </td>
        </tr>
      )}
    </>
  )
}

interface Props {
  name: string
  counts?: Counts
  // The run is still going.
  active: boolean
  live: boolean
  lines: LogLine[]
  selected: string | null
  onSelect: (id: string | null) => void
  // What a row is, from the run's source (the registry's workListCaption);
  // none for a source the registry does not know.
  caption?: string
}

export default function WorkTree({name, counts, active, live, lines, selected, onSelect, caption}: Props) {
  const [state, setState] = useState<StateFilter>('all')
  const [search, setSearch] = useState('')
  const [q, setQ] = useState('')
  // The sort lives in the URL so a reload or a shared link keeps it.
  const [params, setParams] = useSearchParams()
  const sortParam = params.get('sort')
  const sort: ItemSort = isSort(sortParam) ? sortParam : DEFAULT_SORT
  const setSort = (v: ItemSort) => setParams((prev) => {
    const next = new URLSearchParams(prev)
    if (v === DEFAULT_SORT) next.delete('sort')
    else next.set('sort', v)
    return next
  }, {replace: true})
  const [stripPick, setStripPick] = useState<string | null>(null)
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const [openProblems, setOpenProblems] = useState(false)
  const [collapsed, setCollapsed] = useState(false)

  useEffect(() => {
    const h = setTimeout(() => setQ(search.trim()), 250)
    return () => clearTimeout(h)
  }, [search])

  const filtered = state !== 'all' || q !== ''
  const selectedInStrip = selected !== null && selected === stripPick
  const select = (id: string | null) => {
    setStripPick(null)
    onSelect(id)
  }
  const t: TreeState = {
    name, state, q, sort, filtered, open, openProblems, collapsed, selected, selectedInStrip, onSelect: select, live, lines,
    toggle: (id, o) => setOpen((prev) => ({...prev, [id]: o})),
  }

  return (
    <section className="panel" aria-labelledby="tree-title">
      <div className="panel-head flex-wrap !items-baseline">
        <h2 id="tree-title" className="panel-title">Work list</h2>
        {caption && <span className="text-xs text-weeb-fg-muted">{caption}</span>}
      </div>
      <div className="panel-body !pb-3 flex flex-wrap items-center gap-2">
        <NowScraping name={name} live={live} active={active} selected={selected}
                     onSelect={(id) => {
                       setStripPick(id)
                       onSelect(id)
                     }}/>
        {selectedInStrip && (
          <div className="inset w-full overflow-hidden !bg-weeb-bg">
            <ItemDetail name={name} id={selected!} lines={lines} live={live} onClose={() => select(null)}/>
          </div>
        )}
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Show">
          {FILTERS.map((f) => (
            <Chip key={f.id} size="sm" selected={state === f.id} ariaPressed={state === f.id}
                  count={counts && f.count ? f.count(counts) : undefined}
                  onClick={() => setState(f.id)}>{f.label}</Chip>
          ))}
        </div>
        <input className="field field--sm w-full sm:w-56 sm:ml-2" type="search" placeholder="Title, name or URL"
               aria-label="Search items" value={search} onChange={(e) => setSearch(e.target.value)}/>
        <label className="flex items-center gap-2 text-xs text-weeb-fg-muted">
          Sort
          <select className="field field--sm !w-auto" value={sort} onChange={(e) => setSort(e.target.value as ItemSort)}>
            {SORTS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </label>
        <div className="flex gap-1.5 lg:ml-auto">
          <Chip size="sm" onClick={() => {
            setOpen({})
            setCollapsed(false)
            setOpenProblems(true)
            setState('all')
            setSearch('')
          }}>Open everything with problems</Chip>
          <Chip size="sm" onClick={() => {
            setOpen({})
            setOpenProblems(false)
            setCollapsed(true)
          }}>Collapse all</Chip>
        </div>
        {filtered && (
          <p className="w-full text-xs text-weeb-fg-muted m-0">
            Showing matching items with the pages they hang under, opened for you. Greyed rows are only there for what is below them.
          </p>
        )}
      </div>
      <div className="overflow-x-auto">
        {/* Fixed columns from md up; below that hidden columns would still
            take their width, so the layout is automatic. */}
        <table className="data-table md:table-fixed md:min-w-[46rem]">
          <colgroup className="max-md:hidden">
            <col/>
            <col className="w-[14.5rem]"/>
            <col className="w-[12rem]"/>
            <col className="w-[5.5rem]"/>
            <col className="w-[7.5rem]"/>
          </colgroup>
          <thead>
          <tr>
            <th>Item</th>
            <th className="max-sm:hidden">Status</th>
            <th className="max-sm:hidden">Queued below it</th>
            <th className="max-md:hidden">Attempt</th>
            <th className="max-md:hidden">Time</th>
          </tr>
          </thead>
          <tbody>
          <Level parent="root" depth={0} t={t}/>
          </tbody>
        </table>
      </div>
    </section>
  )
}
