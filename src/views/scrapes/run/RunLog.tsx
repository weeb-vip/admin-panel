import React, {useEffect, useMemo, useRef, useState} from 'react'
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome'
import {faFilter} from '@fortawesome/free-solid-svg-icons'
import Chip from '../../../components/Chip'
import {LogLine} from './logLines'
import {n} from './format'

interface Props {
  title: string
  pod?: string
  lines: LogLine[]
  received: number
  status: string
  live: boolean
  // Selected in the work list: only its lines are shown.
  item?: { id: string, title: string } | null
  onClearItem: () => void
  onPickItem: (id: string) => void
  cancel?: React.ReactNode
}

// The pod's log, as a terminal: time | level | message. It follows new lines
// until you scroll up, and picks up again at the bottom.
export default function RunLog({title, pod, lines, received, status, live, item, onClearItem, onPickItem, cancel}: Props) {
  const [filter, setFilter] = useState('')
  const [hideDebug, setHideDebug] = useState(false)
  const [follow, setFollow] = useState(true)
  const scroller = useRef<HTMLDivElement>(null)

  const visible = useMemo(() => {
    const f = filter.trim().toLowerCase()
    return lines.filter((l) => (!hideDebug || l.level !== 'debug')
      && (!item || l.item === item.id)
      && (!f || l.message.toLowerCase().includes(f) || (l.item ?? '').toLowerCase().includes(f)))
  }, [lines, filter, hideDebug, item])

  useEffect(() => {
    if (follow && scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight
  }, [visible, follow])

  const onScroll = () => {
    const el = scroller.current
    if (!el) return
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 24
    if (atBottom !== follow) setFollow(atBottom)
  }
  const dropped = received - lines.length

  return (
    <section className="panel overflow-hidden" aria-labelledby="log-title">
      <div className="panel-head flex-wrap gap-y-2">
        <div className="min-w-0 flex items-baseline gap-3 flex-wrap">
          <h2 id="log-title" className="panel-title truncate">Log · {title}</h2>
          {pod && <span className="num text-weeb-fg-muted !text-[11.5px]">{pod}</span>}
        </div>
        <div className="flex flex-wrap items-center gap-3 ml-auto">
          {item && (
            <Chip size="sm" tone="accent" onClick={onClearItem} title="Show every line">
              Only {item.title} <span aria-hidden="true">×</span>
            </Chip>
          )}
          <div className="field-wrap w-44">
            <FontAwesomeIcon icon={faFilter} className="field-icon !text-[11px]" aria-hidden="true"/>
            <input className="field field--sm has-icon" placeholder="Filter lines" aria-label="Filter lines"
                   value={filter} onChange={(e) => setFilter(e.target.value)}/>
          </div>
          <label className="check !text-xs">
            <input type="checkbox" checked={hideDebug} onChange={(e) => setHideDebug(e.target.checked)}/>
            Hide debug
          </label>
          {follow
            ? <span className="text-xs text-weeb-fg-secondary inline-flex items-center gap-1.5" aria-live="polite">
                <span className={`chip-dot ${live ? 'chip-dot--live' : ''}`} style={{background: live ? 'var(--weeb-green)' : 'var(--weeb-fg-muted)'}}/>
                Following
              </span>
            : <button type="button" className="link text-xs" onClick={() => setFollow(true)}>Paused · jump to latest</button>}
          {cancel}
        </div>
      </div>
      <div ref={scroller} onScroll={onScroll} className="runlog h-[28rem] overflow-auto py-3" role="log" aria-label="Pod log">
        {dropped > 0 && <div className="runlog-line"><span className="runlog-time"/><span className="runlog-level"/><span className="text-weeb-fg-muted italic">… {n(dropped)} earlier lines not kept</span></div>}
        {visible.map((l) => (
          <div key={l.id} className={`runlog-line runlog--${l.level}`}>
            <span className="runlog-time">{l.time}</span>
            <span className="runlog-level">{l.level === 'other' ? '' : l.level.toUpperCase()}</span>
            <span>
              {l.item && !item && (
                <button type="button" className="runlog-item mr-1.5" onClick={() => onPickItem(l.item!)}
                        title="Show this item in the work list">{l.item}</button>
              )}
              {l.message}
            </span>
          </div>
        ))}
        {lines.length === 0 && <div className="runlog-line"><span className="runlog-time"/><span className="runlog-level"/><span className="text-weeb-fg-muted italic">{status}</span></div>}
        {lines.length > 0 && visible.length === 0 && <div className="runlog-line"><span className="runlog-time"/><span className="runlog-level"/><span className="text-weeb-fg-muted italic">No lines match.</span></div>}
        {live && <div className="runlog-line"><span className="runlog-time"/><span className="runlog-level"/><span className="text-weeb-fg-muted"><span className="runlog-cursor">▍</span> waiting for more lines…</span></div>}
      </div>
      <div className="panel-foot !py-2 num text-weeb-fg-muted">
        {visible.length === lines.length ? `${n(lines.length)} lines` : `${n(visible.length)} of ${n(lines.length)} lines`}
        {!live && status !== 'streaming' ? ` · ${status}` : ''}
      </div>
    </section>
  )
}
