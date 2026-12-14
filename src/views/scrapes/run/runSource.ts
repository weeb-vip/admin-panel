import {KindCounts, RunSummary, ScrapeSource} from '../../../services/api/scrapes'

// The registry source a run belongs to: the one whose items the run has
// most of, else the one that claims its kind. A scheduled run's kind is
// "cronjob", so its items are what tell. Undefined when nothing fits (a
// kind this panel's registry does not know).
export function sourceOfRun(kind: string, byKind: KindCounts[] | undefined, sources: ScrapeSource[] | undefined): ScrapeSource | undefined {
  if (!sources?.length) return undefined
  let best: ScrapeSource | undefined
  let most = 0
  for (const src of sources) {
    const n = (byKind ?? []).filter((k) => src.itemKinds?.includes(k.kind)).reduce((sum, k) => sum + k.known, 0)
    if (n > most) {
      best = src
      most = n
    }
  }
  return best ?? sources.find((src) => src.runKinds?.includes(kind))
}

export interface ExpectedEta {
  // The stat's value and its label.
  text: string
  note: string
}

const fmt = (v: number) => v.toLocaleString('en-US')

function minutesText(secs: number): string {
  const m = Math.round(secs / 60)
  if (m < 1) return 'under a minute'
  if (m < 90) return `~${m} min`
  return `~${Math.round(m / 6) / 10} h`
}

// The run's expected size, when its scraper said: "about N" or, while it
// can still grow, "at least N". Never below what is already known.
export function expectedTotal(s: RunSummary): { n: number, atLeast: boolean } | undefined {
  if (s.expected == null) return undefined
  return {n: Math.max(s.expected, s.counts.known), atLeast: !!s.expectedMore}
}

// The time left from the expected size: what is left of it at the recent
// finishing rate. Undefined when the run has no expected size, has ended,
// or nothing finished lately (the server's ETA says why then). running: the
// run's Job is running or pending, which outweighs a summary that says the
// run ended (an older API ended a run at its first pass's summary).
export function expectedEta(s: RunSummary, running = false): ExpectedEta | undefined {
  const total = expectedTotal(s)
  if (!total || s.throughputPerMin <= 0) return undefined
  if (!running && (!s.live || s.eta.state === 'finished')) return undefined
  const left = Math.max(total.n - s.counts.finished, 0)
  const secs = (left / s.throughputPerMin) * 60
  const rate = `${fmt(Math.round(s.throughputPerMin))}/min`
  if (total.atLeast) {
    const t = minutesText(secs)
    return {text: t === 'under a minute' ? 'At least a minute' : `At least ${t.replace('~', '')}`,
      note: `estimate · at least ${fmt(left)} left at ${rate}; more to discover`}
  }
  const t = minutesText(secs)
  return {text: t === 'under a minute' ? 'Under a minute' : t,
    note: `estimate · ${fmt(left)} of about ${fmt(total.n)} left at ${rate}`}
}

// The stat for the time left, from the server's ETA. A run whose Job is
// running is never "Finished": its time left is unknown instead.
export function etaStat(s: RunSummary, running = false): ExpectedEta {
  const eta = s.eta
  if (eta.state === 'finished' && running) {
    return {text: '—', note: 'time left unknown · the run is still going'}
  }
  switch (eta.state) {
    case 'finished':
      return {text: 'Finished', note: eta.note || 'time left'}
    case 'not_yet':
      return {text: 'Not yet', note: eta.note || 'time left'}
    case 'estimate': {
      const t = minutesText(eta.seconds ?? 0)
      return {text: t === 'under a minute' ? 'Under a minute' : t, note: eta.note || 'time left'}
    }
    default:
      return {text: '—', note: eta.note || 'time left'}
  }
}

// What the run's passes say, when it has had more than one: "pass 2" while
// it runs, "2 passes" once it is done. Undefined for a run of one pass.
export function passesText(s: RunSummary, running: boolean): string | undefined {
  const started = s.passesStarted ?? 0
  if (started < 2) return undefined
  return running ? `pass ${started}` : `${started} passes`
}
