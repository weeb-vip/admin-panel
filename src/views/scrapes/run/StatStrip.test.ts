import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {describe, expect, it} from 'vitest'
import {RunSummary} from '../../../services/api/scrapes'
import StatStrip from './StatStrip'
import {axisWidth, niceMax} from './ProgressChart'

const confused: RunSummary = {
  run: 'r', hasEvents: true, live: false, workers: 1, byKind: [], series: [], stepSeconds: 5,
  window: {seconds: 120, queued: 3676, finished: 3675},
  throughputPerMin: 548507,
  eta: {state: 'finished', growing: false, note: 'took 0s'},
  deduped: 0, lastSeq: 68285, passesStarted: 2, passesEnded: 1,
  counts: {queued: 0, running: 2, retrying: 0, ok: 26178, partial: 0, failed: 1, known: 26181, finished: 26179, done: 26178},
}

const render = (running: boolean) => renderToStaticMarkup(React.createElement(StatStrip, {summary: confused, running}))

describe('the stat strip', () => {
  it('does not say Finished while the run is running', () => {
    const html = render(true)
    expect(html).not.toContain('Finished')
    expect(html).not.toContain('took 0s')
    expect(html).toContain('time left unknown')
    expect(html).toContain('in the last 2 min')
    expect(html).not.toContain('548507/min')
  })

  it('says Finished for a run that is over', () => {
    const html = render(false)
    expect(html).toContain('Finished')
    expect(html).toContain('548507/min')
  })
})

describe('the chart\'s y-axis', () => {
  it('leaves room for its widest label', () => {
    // "10,000" was cut to "0,000" in a fixed 44px gutter.
    expect(axisWidth(niceMax(9000))).toBeGreaterThanOrEqual(45 + 8)
    expect(axisWidth(niceMax(26181))).toBeGreaterThanOrEqual(45 + 8)
    expect(axisWidth(niceMax(1_200_000))).toBeGreaterThanOrEqual(9 * 7.5 + 8)
    expect(axisWidth(4)).toBeLessThan(44)
  })
})
