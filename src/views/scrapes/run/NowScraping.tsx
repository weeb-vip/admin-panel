import React, {useEffect, useState} from 'react'
import {useQuery} from '@tanstack/react-query'
import {listItems} from '../../../services/api/scrapes'
import {duration, itemTitle, kindLabel, n} from './format'

// How many running items the strip shows; a run has a handful of workers.
const LIMIT = 12

interface Props {
  name: string
  // Lines and progress events are arriving: those refresh the strip.
  live: boolean
  // The run is still going; without a live stream the strip polls instead.
  active: boolean
  selected: string | null
  onSelect: (id: string | null) => void
}

// What the workers have in hand right now, above the work list, with how long
// each has been at it. Hidden when nothing is running.
export default function NowScraping({name, live, active, selected, onSelect}: Props) {
  const q = useQuery({
    // Under ['scrape-run', name] so progress events refetch it with the rest.
    queryKey: ['scrape-run', name, 'running'],
    queryFn: () => listItems(name, {state: 'running', sort: 'queue', limit: LIMIT}),
    // The same fallback as the summary when progress events do not arrive.
    refetchInterval: active && !live ? 10000 : false,
    keepPreviousData: true,
  })
  const items = [...(q.data?.items ?? [])]
    .filter((it) => it.state === 'running')
    .sort((a, b) => (b.startedAt ?? '').localeCompare(a.startedAt ?? ''))
  const total = q.data?.total ?? 0

  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (items.length === 0) return undefined
    const h = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(h)
  }, [items.length])

  if (items.length === 0) return null
  return (
    <div className="now-strip w-full" aria-labelledby="now-title">
      <div className="now-strip-head">
        <span className="chip-dot chip-dot--live" style={{background: 'var(--weeb-accent-text)'}} aria-hidden="true"/>
        <span id="now-title">Now scraping</span>
        <span className="num !text-[11px] text-weeb-fg-secondary normal-case tracking-normal">
          {n(total)}{total > items.length ? ` · showing ${n(items.length)}` : ''}
        </span>
      </div>
      <div className="now-strip-list">
        {items.map((it) => {
          const title = itemTitle(it)
          const isSel = selected === it.id
          return (
            <button key={it.id} type="button" className={`now-item ${isSel ? 'is-selected' : ''}`}
                    aria-pressed={isSel} title={`${title} — ${it.url}`}
                    onClick={() => onSelect(isSel ? null : it.id)}>
              <span className="now-item-title">
                <span className="truncate flex-1">{title}</span>
                <span className="now-elapsed">{it.startedAt ? duration(now - new Date(it.startedAt).getTime()) : '–'}</span>
              </span>
              <span className="now-item-meta block">
                {kindLabel(it.kind)}
                {it.worker != null ? ` · worker ${it.worker}` : ''}
                {' · '}
                <span className={it.attempt > 1 ? 'text-weeb-amber' : ''}>attempt {Math.max(it.attempt, 1)} of {it.maxAttempts}</span>
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
