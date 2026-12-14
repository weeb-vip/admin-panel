import React from 'react'
import {RunSummary} from '../../../services/api/scrapes'
import SegBar from './SegBar'
import {n} from './format'
import {etaStat, expectedEta, expectedTotal} from './runSource'

function Stat({value, label, tone, title}: { value: React.ReactNode, label: React.ReactNode, tone?: string, title?: string }) {
  return (
    <div title={title}>
      <div className={`stat-value ${tone || ''}`}>{value}</div>
      <div className="stat-label">{label}</div>
    </div>
  )
}

// caption is the run's source's line about what its items add (the source
// registry's runCaption); none for a source the registry does not know.
// running: the run's Job is running or pending; it outweighs a summary that
// says the run is over.
export default function StatStrip({summary, caption, running = false}: { summary: RunSummary, caption?: string, running?: boolean }) {
  const c = summary.counts
  const grew = summary.window.queued
  const live = summary.live || running
  const expected = expectedTotal(summary)
  const eta = expectedEta(summary, running) ?? etaStat(summary, running)
  const fromExpected = !!expectedEta(summary, running)
  // An older API ended a running run at its first pass's summary and took
  // its rate over that instant: no rate is better than that one.
  const confused = running && summary.eta.state === 'finished'
  const barTotal = expected ? expected.n : c.known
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
        {expected ? (
          <Stat value={<><span className="text-sm font-normal text-weeb-fg-secondary">{expected.atLeast ? 'at least' : 'about'}</span> {n(expected.n)}</>}
                label={<>titles in all · {n(c.known)} known so far</>}
                title={expected.atLeast
                  ? 'The source\'s count for the parts of its catalogue reached so far; the rest are still to be discovered, so this can grow.'
                  : 'The source\'s own count of the titles this run covers.'}/>
        ) : (
          <Stat value={n(c.known)}
                label={<>known so far{live && <> · <span className={grew ? 'text-weeb-amber' : ''}>+{n(grew)} in the last 2 min</span></>}</>}
                title="Every page queued so far. Pages queue more pages, so this grows while the run works."/>
        )}
        <Stat value={confused ? '—' : `${Math.round(summary.throughputPerMin)}/min`} label="finishing, last 2 min"/>
        {fromExpected
          ? <Stat value={eta.text} label={eta.note} title="An estimate: what is left of the expected titles at the rate items finished over the last 2 minutes."/>
          : <Stat value={eta.text} label={eta.note}/>}
      </div>
      <div className="space-y-2">
        <SegBar total={barTotal}
                seg={{ok: c.ok, partial: c.partial, failed: c.failed, running: c.running, retrying: c.retrying}}
                label={expected
                  ? `${n(c.finished)} of ${expected.atLeast ? 'at least' : 'about'} ${n(expected.n)} expected items finished, ${n(c.failed)} failed`
                  : `${n(c.finished)} of ${n(c.known)} known items finished, ${n(c.failed)} failed`}/>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-weeb-fg-secondary">
          <span><span className="seg-key seg--ok"/>done</span>
          <span><span className="seg-key seg--partial"/>partial page</span>
          <span><span className="seg-key seg--failed"/>failed</span>
          <span><span className="seg-key seg--running"/>running</span>
          <span><span className="seg-key seg--retrying"/>retrying</span>
          <span><span className="seg-key seg-key--queued"/>up next</span>
          <span className="sm:ml-auto text-weeb-fg-muted">
            {expected
              ? `Out of ${expected.atLeast ? 'at least' : 'about'} ${n(expected.n)} expected${expected.atLeast ? ', more to discover' : ''}.`
              : 'Out of what is known now.'}
            {caption && <> {caption}</>}
          </span>
        </div>
      </div>
    </section>
  )
}
