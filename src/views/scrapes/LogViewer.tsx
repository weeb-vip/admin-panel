import React, {useEffect, useMemo, useRef, useState} from 'react'
import {followLogs, ScrapeRun} from '../../services/api/scrapes'
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome'
import {faFilter, faTerminal} from '@fortawesome/free-solid-svg-icons'
import Chip from '../../components/Chip'
import Button, {ButtonColor} from '../../components/Button'

// Lines kept in memory; a full catalogue scrape logs far more than a browser
// tab should hold.
const MAX_LINES = 5000

// eslint-disable-next-line no-control-regex
const ANSI = /\x1b\[[0-9;]*m/g

type Level = 'error' | 'warn' | 'info' | 'debug' | 'other'

function levelOf(line: string): Level {
  const m = line.match(/\b(ERROR|WARN|WARNING|INFO|DEBUG|VERBOSE)\b/)
  switch (m?.[1]) {
    case 'ERROR':
      return 'error'
    case 'WARN':
    case 'WARNING':
      return 'warn'
    case 'INFO':
      return 'info'
    case 'DEBUG':
    case 'VERBOSE':
      return 'debug'
    default:
      return 'other'
  }
}

const LEVEL_STYLE: Record<Level, string> = {
  error: 'text-weeb-red',
  warn: 'text-weeb-amber',
  info: 'text-weeb-fg',
  debug: 'text-weeb-fg-muted',
  other: 'text-weeb-fg-secondary',
}

interface Line {
  id: number
  text: string
  level: Level
}

interface Props {
  name: string
  onClose: () => void
  onEnded: (run: ScrapeRun) => void
}

export default function LogViewer({name, onClose, onEnded}: Props) {
  const [lines, setLines] = useState<Line[]>([])
  // Every line received, so lines dropped from the front can be counted.
  const [received, setReceived] = useState<number>(0)
  const [status, setStatus] = useState<string>('connecting…')
  const [ended, setEnded] = useState<ScrapeRun | null>(null)
  const [filter, setFilter] = useState<string>('')
  const [hideDebug, setHideDebug] = useState<boolean>(false)
  const [follow, setFollow] = useState<boolean>(true)
  const scroller = useRef<HTMLDivElement>(null)
  const onEndedRef = useRef(onEnded)
  onEndedRef.current = onEnded

  useEffect(() => {
    setLines([])
    setReceived(0)
    setEnded(null)
    setStatus('connecting…')
    setFollow(true)
    let next = 0
    // Lines arrive faster than React should render; batch them per frame.
    let pending: Line[] = []
    let frame = 0
    const flush = () => {
      frame = 0
      const batch = pending
      pending = []
      setReceived((n) => n + batch.length)
      setLines((prev) => prev.concat(batch).slice(-MAX_LINES))
    }
    const stop = followLogs(name, {
      onLine: (raw) => {
        const text = raw.replace(ANSI, '')
        pending.push({id: next++, text, level: levelOf(text)})
        if (!frame) frame = requestAnimationFrame(flush)
        setStatus('streaming')
      },
      onStatus: setStatus,
      onEnd: (run) => {
        setEnded(run)
        setStatus(run.status)
        onEndedRef.current(run)
      },
      onError: (message) => setStatus(message),
    })
    return () => {
      stop()
      if (frame) cancelAnimationFrame(frame)
    }
  }, [name])

  const visible = useMemo(() => {
    const f = filter.trim().toLowerCase()
    return lines.filter((l) => (!hideDebug || l.level !== 'debug') && (!f || l.text.toLowerCase().includes(f)))
  }, [lines, filter, hideDebug])

  useEffect(() => {
    if (follow && scroller.current) {
      scroller.current.scrollTop = scroller.current.scrollHeight
    }
  }, [visible, follow])

  // Scrolling up pauses following; scrolling back to the bottom resumes it.
  const onScroll = () => {
    const el = scroller.current
    if (!el) return
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 24
    if (atBottom !== follow) setFollow(atBottom)
  }

  const live = !ended && status === 'streaming'
  const dropped = received - lines.length

  return (
    <section className="panel overflow-hidden" aria-label={`Logs for ${name}`}>
      <div className="panel-head flex-wrap !justify-start">
        <FontAwesomeIcon icon={faTerminal} className="text-weeb-fg-muted text-xs"/>
        <span className="num !text-[13px] text-weeb-fg">{name}</span>
        <Chip size="sm" tone={ended?.status === 'failed' ? 'red' : live ? 'accent' : 'neutral'} dot live={live}
              className="!whitespace-normal text-left">
          {status}{ended?.reason ? ` · ${ended.reason}` : ''}
        </Chip>
        <div className="flex-grow"/>
        <div className="field-wrap w-48">
          <FontAwesomeIcon icon={faFilter} className="field-icon !text-[11px]" aria-hidden="true"/>
          <input className="field field--sm has-icon" placeholder="Filter lines" aria-label="Filter lines"
                 value={filter} onChange={(e) => setFilter(e.target.value)}/>
        </div>
        <label className="check !text-xs">
          <input type="checkbox" checked={hideDebug} onChange={(e) => setHideDebug(e.target.checked)}/>
          Hide debug
        </label>
        {!follow && (
          <button className="link text-xs" onClick={() => setFollow(true)}>
            Jump to latest
          </button>
        )}
        <Button color={ButtonColor.transparent} size="xs" showLabel label="Close" onClick={onClose}/>
      </div>
      <div ref={scroller} onScroll={onScroll}
           className="logs h-[32rem] overflow-auto px-5 py-3">
        {dropped > 0 && <div className="text-weeb-fg-muted italic">… {dropped} earlier lines not kept</div>}
        {visible.map((l) => (
          <div key={l.id} className={`whitespace-pre-wrap break-all ${LEVEL_STYLE[l.level]}`}>{l.text}</div>
        ))}
        {lines.length === 0 && <div className="text-weeb-fg-muted italic">{status}</div>}
      </div>
      <div className="panel-foot !py-2 num text-weeb-fg-muted">
        {visible.length === lines.length ? `${lines.length} lines` : `${visible.length} of ${lines.length} lines`}
      </div>
    </section>
  )
}
