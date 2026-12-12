import {useEffect, useRef, useState} from 'react'
import {useQueryClient} from '@tanstack/react-query'
import {followLogs, ProgressChanges, ScrapeRun} from '../../../services/api/scrapes'
import {LogLine, parseLine} from './logLines'

// Lines kept in memory; a full catalogue scrape logs far more than a browser
// tab should hold.
const MAX_LINES = 5000

export interface RunStream {
  lines: LogLine[]
  // Lines received in all, so those dropped from the front can be counted.
  received: number
  status: string
  ended: ScrapeRun | null
  // Whether lines are arriving now.
  live: boolean
  lastProgress: ProgressChanges | null
}

// One connection per run page: log lines for the log panel, and "progress"
// events, on which the page's progress queries refetch.
export function useRunStream(name: string, onEnded?: (run: ScrapeRun) => void): RunStream {
  const queryClient = useQueryClient()
  const [lines, setLines] = useState<LogLine[]>([])
  const [received, setReceived] = useState(0)
  const [status, setStatus] = useState('connecting…')
  const [ended, setEnded] = useState<ScrapeRun | null>(null)
  const [lastProgress, setLastProgress] = useState<ProgressChanges | null>(null)
  const onEndedRef = useRef(onEnded)
  onEndedRef.current = onEnded

  useEffect(() => {
    setLines([])
    setReceived(0)
    setEnded(null)
    setStatus('connecting…')
    let next = 0
    let last: LogLine | undefined
    // Lines arrive faster than React should render; batch them per frame.
    let pending: LogLine[] = []
    let frame = 0
    const flush = () => {
      frame = 0
      const batch = pending
      pending = []
      setReceived((c) => c + batch.length)
      setLines((prev) => prev.concat(batch).slice(-MAX_LINES))
    }
    const refresh = () => queryClient.invalidateQueries(['scrape-run', name])
    const stop = followLogs(name, {
      onLine: (raw) => {
        last = parseLine(raw, next++, last)
        pending.push(last)
        if (!frame) frame = requestAnimationFrame(flush)
        setStatus('streaming')
      },
      onStatus: setStatus,
      onProgress: (changes) => {
        setLastProgress(changes)
        refresh()
      },
      onEnd: (run) => {
        setEnded(run)
        setStatus(run.status)
        refresh()
        queryClient.invalidateQueries(['scrape-runs'])
        onEndedRef.current?.(run)
      },
      onError: setStatus,
    })
    return () => {
      stop()
      if (frame) cancelAnimationFrame(frame)
    }
  }, [name, queryClient])

  return {lines, received, status, ended, live: !ended && status === 'streaming', lastProgress}
}
