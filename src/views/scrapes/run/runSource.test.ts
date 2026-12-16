import {describe, expect, it} from 'vitest'
import {KindCounts, RunSummary, ScrapeSource} from '../../../services/api/scrapes'
import {etaStat, expectedEta, expectedTotal, passesText, sourceOfRun} from './runSource'
import registry from '../fixtures/sources.json'

const src = (id: string, runKinds: string[], itemKinds: string[], runCaption?: string) =>
  ({id, label: id, description: '', exclusive: false, media: [], options: [], runKinds, itemKinds, runCaption}) as ScrapeSource

const sources = [
  src('mal', ['seasonal', 'year', 'anime', 'manga', 'collect', 'items'], ['season', 'anime', 'cast', 'episodes', 'character', 'person'], 'Every anime adds a cast list'),
  src('anilist', ['anilist'], ['anilist'], 'One item per AniList title'),
  src('tvdb', ['tvdb'], []),
]

const kinds = (...k: [string, number][]) => k.map(([kind, known]) => ({kind, known}) as KindCounts)

describe('sourceOfRun', () => {
  it('tells a scheduled run by its items', () => {
    expect(sourceOfRun('cronjob', kinds(['anilist', 40]), sources)?.id).toBe('anilist')
    expect(sourceOfRun('cronjob', kinds(['anime', 3], ['cast', 3], ['person', 30]), sources)?.id).toBe('mal')
  })

  it('falls back to the run kind before any item', () => {
    expect(sourceOfRun('anilist', [], sources)?.id).toBe('anilist')
    expect(sourceOfRun('seasonal', undefined, sources)?.runCaption).toBe('Every anime adds a cast list')
    expect(sourceOfRun('tvdb', [], sources)?.runCaption).toBeUndefined()
  })

  it('knows nothing of a kind no source claims, or without the registry', () => {
    expect(sourceOfRun('cronjob', kinds(['kitsu', 5]), sources)).toBeUndefined()
    expect(sourceOfRun('anilist', kinds(['anilist', 5]), undefined)).toBeUndefined()
    // An older API's registry has no kinds at all.
    expect(sourceOfRun('anilist', kinds(['anilist', 5]), [{...sources[1], runKinds: undefined, itemKinds: undefined}])).toBeUndefined()
  })
})

const summary = (over: Partial<RunSummary> & { known?: number, finished?: number }): RunSummary => ({
  run: 'r', hasEvents: true, live: true, workers: 1, byKind: [], series: [], stepSeconds: 5,
  window: {seconds: 120, queued: 50, finished: 80},
  throughputPerMin: 40,
  eta: {state: 'not_yet', growing: true, note: 'list grew'},
  deduped: 0, lastSeq: 9,
  counts: {queued: 0, running: 1, retrying: 0, ok: 0, partial: 0, failed: 0, known: over.known ?? 1000, finished: over.finished ?? 800, done: over.finished ?? 800},
  ...over,
})

describe('expectedEta', () => {
  it('is what is left of the expected titles at the recent rate', () => {
    const eta = expectedEta(summary({expected: 4800, expectedMore: false}))
    // 4,000 left at 40/min is 100 min
    expect(eta).toEqual({text: '~1.7 h', note: 'estimate · 4,000 of about 4,800 left at 40/min'})
  })

  it('says at least while there is more to discover', () => {
    const eta = expectedEta(summary({expected: 2000, expectedMore: true}))
    expect(eta?.text).toBe('At least 30 min')
    expect(eta?.note).toContain('at least 1,200 left at 40/min')
    expect(eta?.note).toContain('more to discover')
  })

  it('never counts below what is known', () => {
    expect(expectedTotal(summary({expected: 500, known: 1000}))).toEqual({n: 1000, atLeast: false})
  })

  it('leaves the server ETA alone without an expected count, a rate, or a live run', () => {
    expect(expectedEta(summary({}))).toBeUndefined()
    expect(expectedEta(summary({expected: 4800, throughputPerMin: 0}))).toBeUndefined()
    expect(expectedEta(summary({expected: 4800, live: false, eta: {state: 'finished', growing: false, note: 'took 2h'}}))).toBeUndefined()
  })
})

describe('captions from the registry', () => {
  const all = (registry as unknown as { sources: ScrapeSource[] }).sources

  it('gives a MAL run today\'s chart and work list lines', () => {
    const mal = sourceOfRun('seasonal', kinds(['anime', 3], ['cast', 3]), all)
    expect(mal?.chartCaption).toBe('The dashed line climbs as pages queue more pages; the run is done when green meets it and it stops climbing.')
    expect(mal?.workListCaption).toContain('under the page that queued it')
  })

  it('gives an AniList run its own lines', () => {
    const al = sourceOfRun('cronjob', kinds(['anilist', 40]), all)
    expect(al?.runCaption).toContain('AniList title')
    expect(al?.chartCaption).not.toContain('queue more pages')
    expect(al?.workListCaption).toContain('AniList title')
  })

  it('has none for a source that reports no items', () => {
    const tvdb = sourceOfRun('tvdb', [], all)
    expect(tvdb?.id).toBe('tvdb')
    expect(tvdb?.chartCaption).toBeUndefined()
  })
})

// The live AniList run as an older API reports it: the anime pass's summary
// ended it while the manga pass runs.
const confused = (over: Partial<RunSummary> = {}) => summary({
  live: false, throughputPerMin: 548507,
  eta: {state: 'finished', growing: false, note: 'took 0s'},
  passesStarted: 2, passesEnded: 1, ...over,
})

describe('a running run is never finished', () => {
  it('shows the time left as unknown while the Job runs', () => {
    expect(etaStat(confused(), true)).toEqual({text: '—', note: 'time left unknown · the run is still going'})
  })

  it('says Finished once the Job has', () => {
    expect(etaStat(confused(), false)).toEqual({text: 'Finished', note: 'took 0s'})
  })

  it('reads the other states as before', () => {
    expect(etaStat(summary({eta: {state: 'estimate', seconds: 600, growing: false, note: 'list stable'}})).text).toBe('~10 min')
    expect(etaStat(summary({eta: {state: 'estimate', seconds: 20, growing: false, note: ''}})).text).toBe('Under a minute')
    expect(etaStat(summary({eta: {state: 'estimate', seconds: 3 * 3600, growing: false, note: ''}})).text).toBe('~3 h')
    expect(etaStat(summary({})).text).toBe('Not yet')
    expect(etaStat(summary({eta: {state: 'unknown', growing: false, note: 'no items finished yet'}}))).toEqual({text: '—', note: 'no items finished yet'})
  })

  it('still estimates from the expected size while the Job runs', () => {
    expect(expectedEta(confused({expected: 4400, throughputPerMin: 120}), true)?.text).toBe('~30 min')
    expect(expectedEta(confused({expected: 4400, throughputPerMin: 120}), false)).toBeUndefined()
  })
})

describe('passesText', () => {
  it('names the pass while running, counts them after', () => {
    expect(passesText(confused(), true)).toBe('pass 2')
    expect(passesText(confused(), false)).toBe('2 passes')
    expect(passesText(summary({passesStarted: 1}), true)).toBeUndefined()
    expect(passesText(summary({}), true)).toBeUndefined()
  })
})
