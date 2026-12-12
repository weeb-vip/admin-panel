import {differenceInSeconds, format, formatDistanceToNowStrict, isToday, parseISO} from 'date-fns'
import {RunStatus, ScrapeRun} from '../../services/api/scrapes'
import {ChipTone} from '../../components/Chip'

export const STATUS_TONE: Record<RunStatus, ChipTone> = {
  running: 'accent',
  pending: 'amber',
  succeeded: 'green',
  failed: 'red',
  cancelled: 'neutral',
  unknown: 'neutral',
}

// "6m 12s", "1h 4m": how long a run took, or has taken so far.
export function runDuration(run: ScrapeRun, now: Date = new Date()): string {
  const end = run.finishedAt ? parseISO(run.finishedAt) : now
  const s = Math.max(0, differenceInSeconds(end, parseISO(run.createdAt)))
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ${s % 60}s`
  const h = Math.floor(m / 60)
  return h < 24 ? `${h}h ${m % 60}m` : `${Math.floor(h / 24)}d ${h % 24}h`
}

// "6m ago", "2d ago".
export function ago(iso: string): string {
  const s = formatDistanceToNowStrict(parseISO(iso), {roundingMethod: 'floor'})
  return s
    .replace(/ seconds?/, 's').replace(/ minutes?/, 'm').replace(/ hours?/, 'h')
    .replace(/ days?/, 'd').replace(/ months?/, 'mo').replace(/ years?/, 'y') + ' ago'
}

export const startedBy = (run: ScrapeRun): string =>
  run.scheduled ? 'schedule' : run.triggeredBy || 'someone'

// The part of a failure reason before its explanation: "OOMKilled",
// "BackoffLimitExceeded".
export const shortReason = (reason?: string): string =>
  (reason || 'failed').split(':')[0].trim()

export const commandLine = (run: ScrapeRun): string =>
  run.cronJob ? `cronjob ${run.cronJob}` : (run.command ?? []).join(' ')

// "11:42" today, "Fri" this week, "3 Dec" before that.
export function when(iso: string, now: Date = new Date()): string {
  const d = parseISO(iso)
  if (isToday(d)) return format(d, 'HH:mm')
  if (now.getTime() - d.getTime() < 6 * 86400000) return format(d, 'EEE')
  return format(d, 'd MMM')
}

export const pct = (part: number, whole: number): string =>
  whole ? `${(Math.round((part / whole) * 1000) / 10).toLocaleString()}%` : '–'

export const plural = (n: number, one: string, many = `${one}s`) =>
  `${n.toLocaleString()} ${n === 1 ? one : many}`
