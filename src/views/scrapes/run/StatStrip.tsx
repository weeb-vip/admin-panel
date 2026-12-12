import React from 'react'
import {RunSummary} from '../../../services/api/scrapes'
import SegBar from './SegBar'
import {n} from './format'

function etaText(s: RunSummary): string {
  switch (s.eta.state) {
    case 'finished':
      return 'Finished'
    case 'not_yet':
      return 'Not yet'
    case 'estimate': {
      const m = Math.round((s.eta.seconds ?? 0) / 60)
      return m < 1 ? 'Under a minute' : m < 90 ? `~${m} min` : `~${Math.round(m / 6) / 10} h`
    }
    default:
      return '—'
  }
}

function Stat({value, label, tone, title}: { value: React.ReactNode, label: React.ReactNode, tone?: string, title?: string }) {
  return (
    <div title={title}>
      <div className={`stat-value ${tone || ''}`}>{value}</div>
      <div className="stat-label">{label}</div>
    </div>
  )
}

export default function StatStrip({summary}: { summary: RunSummary }) {
  const c = summary.counts
  const grew = summary.window.queued
  const live = summary.live
  return (
    <section className="panel panel-body space-y-4" aria-label="Run progress">
      <div className="stat-strip">
        <Stat value={n(c.done)} label={<>done · {n(c.partial)} partial</>}
              title="Pages that finished, including those that finished with warnings (partial)"/>
        <Stat value={n(c.running)} label="running" tone={c.running ? '!text-weeb-accent-text' : ''}/>
        <Stat value={n(c.queued + c.retrying)} label={<>up next · {n(c.retrying)} retrying</>}
              title="Waiting in the queue, including failed pages that will be tried again"/>
        <Stat value={n(c.failed)} label="failed" tone={c.failed ? '!text-weeb-red' : ''}
              title="Failed every attempt; will not run again in this run"/>
        <div className="stat-divider max-sm:hidden" aria-hidden="true"/>
        <Stat value={n(c.known)}
              label={<>known so far{live && <> · <span className={grew ? 'text-weeb-amber' : ''}>+{n(grew)} in the last 2 min</span></>}</>}
              title="Every page queued so far. Pages queue more pages, so this grows while the run works."/>
        <Stat value={`${Math.round(summary.throughputPerMin)}/min`} label="finishing, last 2 min"/>
        <Stat value={etaText(summary)} label={summary.eta.note || 'time left'}/>
      </div>
      <div className="space-y-2">
        <SegBar total={c.known}
                seg={{ok: c.ok, partial: c.partial, failed: c.failed, running: c.running, retrying: c.retrying}}
                label={`${n(c.finished)} of ${n(c.known)} known items finished, ${n(c.failed)} failed`}/>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-weeb-fg-secondary">
          <span><span className="seg-key seg--ok"/>done</span>
          <span><span className="seg-key seg--partial"/>partial page</span>
          <span><span className="seg-key seg--failed"/>failed</span>
          <span><span className="seg-key seg--running"/>running</span>
          <span><span className="seg-key seg--retrying"/>retrying</span>
          <span><span className="seg-key seg-key--queued"/>up next</span>
          <span className="sm:ml-auto text-weeb-fg-muted">
            Out of what is known now. Every anime adds a cast list and an episode list; every cast list adds characters and voice actors.
          </span>
        </div>
      </div>
    </section>
  )
}
