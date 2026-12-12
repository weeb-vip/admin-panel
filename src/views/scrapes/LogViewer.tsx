import React, {useEffect, useMemo, useRef, useState} from 'react'
import {followLogs, ScrapeRun} from '../../services/api/scrapes'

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
  error: 'text-red-400',
  warn: 'text-amber-300',
  info: 'text-gray-100',
  debug: 'text-gray-400',
  other: 'text-gray-300',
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
    <div className="border border-gray-200 rounded-lg overflow-hidden">
      <div className="flex flex-wrap items-center gap-3 px-4 py-2 bg-gray-50 border-b border-gray-200">
        <span className="font-mono text-sm font-medium text-gray-800">{name}</span>
        <span className={`text-xs ${ended?.status === 'failed' ? 'text-red-700' : 'text-gray-500'}`}>
          {live && <span className="inline-block w-2 h-2 rounded-full bg-green-500 mr-1.5 animate-pulse align-middle"/>}
          {status}{ended?.reason ? ` · ${ended.reason}` : ''}
        </span>
        <div className="flex-grow"/>
        <input className="border border-gray-300 rounded-md px-2 py-1 text-xs w-48" placeholder="Filter lines"
               value={filter} onChange={(e) => setFilter(e.target.value)}/>
        <label className="flex items-center gap-1 text-xs text-gray-700">
          <input type="checkbox" checked={hideDebug} onChange={(e) => setHideDebug(e.target.checked)}/>
          Hide debug
        </label>
        {!follow && (
          <button className="text-xs text-blue-600 hover:text-blue-800" onClick={() => setFollow(true)}>
            Jump to latest
          </button>
        )}
        <button className="text-xs text-gray-600 hover:text-gray-900" onClick={onClose}>Close</button>
      </div>
      <div ref={scroller} onScroll={onScroll}
           className="h-[32rem] overflow-auto bg-gray-900 px-4 py-2 font-mono text-xs leading-5">
        {dropped > 0 && <div className="text-gray-500 italic">… {dropped} earlier lines not kept</div>}
        {visible.map((l) => (
          <div key={l.id} className={`whitespace-pre-wrap break-all ${LEVEL_STYLE[l.level]}`}>{l.text}</div>
        ))}
        {lines.length === 0 && <div className="text-gray-500 italic">{status}</div>}
      </div>
      <div className="px-4 py-1 text-xs text-gray-500 bg-gray-50 border-t border-gray-200">
        {visible.length === lines.length ? `${lines.length} lines` : `${visible.length} of ${lines.length} lines`}
      </div>
    </div>
  )
}
