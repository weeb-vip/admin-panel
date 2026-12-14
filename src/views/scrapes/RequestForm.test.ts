import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {describe, expect, it} from 'vitest'
import {ScrapeApiError, ScrapeRequest, ScrapeRun, SourceCatalog} from '../../services/api/scrapes'
import registry from './fixtures/sources.json'
import RequestForm from './RequestForm'
import {initialState} from './scrapeRequest'
import RunsTable, {groupRuns, requestFinished} from './RunsTable'
import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {otherActionRequest} from './OtherActions'
import {commandLine, planIsStale, PlanList, previewBlocksStart} from './StartScrape'

const catalog = registry as unknown as SourceCatalog
const winter = new Date(2026, 11, 13)

const render = (cat: SourceCatalog, patch = {}) =>
  // createElement rather than JSX: vitest runs React's production build,
  // which has no jsxDEV.
  renderToStaticMarkup(React.createElement(RequestForm, {
    catalog: cat, state: {...initialState(cat, winter), ...patch}, onChange: () => undefined, footer: null,
  }))

describe('RequestForm', () => {
  it('draws the window from the registry, with all new where a source takes it', () => {
    const html = render(catalog, {scope: 'updated', since: '45d'})
    for (const label of ['1 day', '7 days', '30 days', '90 days', 'All new links']) expect(html).toContain(`>${label}</button>`)
    expect(html).toMatch(/id="req-since-days"[^>]*min="1"[^>]*max="365"[^>]*value="45"/)
    expect(render(catalog, {media: 'manga', scope: 'updated'})).not.toContain('All new links')
  })

  it('draws every source from the registry, with reasons for the ones that cannot', () => {
    const html = render(catalog)
    for (const s of catalog.sources) expect(html).toContain(s.label)
    expect(html).toContain('TheTVDB sync refreshes the anime we have linked; it cannot pick titles')
    expect(html).toContain('MangaDex has no anime')
    expect(html).toContain('Data to fetch')
  })

  it('disables a season for manga', () => {
    const html = render(catalog, {media: 'manga', scope: 'catalog'})
    const season = html.match(/<button[^>]*>A season<\/button>/)?.[0] || ''
    expect(season).toContain('disabled=""')
    expect(season).toContain('title="Seasons are anime only"')
    const year = html.match(/<button[^>]*>A year<\/button>/)?.[0] || ''
    expect(year).not.toContain('disabled')
  })

  it('renders a source it has never heard of', () => {
    const kitsu = {
      id: 'kitsu', label: 'Kitsu', description: '', exclusive: false,
      media: [
        {media: 'anime' as const, supported: true, scopes: catalog.scopes.map((s) => ({scope: s.id, supported: true, note: `Kitsu ${s.id}`}))},
        {media: 'manga' as const, supported: false, reason: 'No manga on Kitsu'},
      ],
      options: [{id: 'perMinute', label: 'Requests a minute', type: 'int' as const, default: 30, min: 1, max: 60}],
    }
    const html = render({...catalog, sources: [...catalog.sources, kitsu]}, {picked: {kitsu: true}})
    expect(html).toContain('Kitsu')
    expect(html).toContain('Kitsu season')
    expect(html).toContain('Requests a minute')
  })
})

describe('RequestForm controls', () => {
  it('locks the main page on, and marks the picked chips aria-checked', () => {
    const html = render(catalog, {scope: 'catalog'})
    const main = html.match(/<label[^>]*><input[^>]*>Main page<span[^>]*>\(always\)<\/span><\/label>/)?.[0] || ''
    expect(main).toContain('checked=""')
    expect(main).toContain('disabled=""')
    expect(html).toMatch(/role="radio"[^>]*aria-checked="true"[^>]*>Anime</)
    expect(html).toMatch(/role="radio"[^>]*aria-checked="false"[^>]*>Manga</)
  })
})

describe('Start', () => {
  const req = (since: string): ScrapeRequest => ({media: 'anime', scope: {type: 'updated', since}, sources: [{id: 'anilist'}]})
  it('waits for the plan of exactly this request', () => {
    expect(planIsStale(req('7d'), req('7d'))).toBe(false)
    expect(planIsStale(req('7d'), req('1d'))).toBe(true)
  })

  it('lets Start try when the preview failed for reasons not the request\'s', () => {
    expect(previewBlocksStart(new ScrapeApiError('MyAnimeList: no', 400))).toBe(true)
    expect(previewBlocksStart(new ScrapeApiError('internal error', 500))).toBe(false)
    expect(previewBlocksStart(new TypeError('Failed to fetch'))).toBe(false)
  })

  it('shows a run the server could not plan, and a retry for a failed preview', () => {
    const html = renderToStaticMarkup(React.createElement(PlanList, {
      runs: [{source: 'tvdb', kind: 'tvdb', summary: 'Anime · Titles we have · TheTVDB', command: null, exclusive: false,
        error: 'CronJob tvdb-sync does not exist in scraping'}],
      error: null, loading: false,
    }))
    expect(html).toContain('CronJob tvdb-sync does not exist')
    expect(html).not.toContain('<code')
    const failed = renderToStaticMarkup(React.createElement(PlanList, {runs: undefined, error: 'Could not load the preview; Start still works.', loading: false, onRetry: () => {}}))
    expect(failed).toContain('Retry preview')
  })
})

describe('Recent runs grouping', () => {
  const run = (name: string, request?: string): ScrapeRun => ({
    name, request, kind: 'anilist', summary: name, cronJob: 'anime-scraper', scheduled: false,
    status: 'running', createdAt: '2026-12-13T10:00:00Z',
  })
  it('highlights the request just started', () => {
    const html = renderToStaticMarkup(React.createElement(QueryClientProvider, {client: new QueryClient()},
      React.createElement(RunsTable, {runs: [run('a', 'r1'), run('c', 'r1'), run('b')], onSelect: () => undefined, highlight: 'r1'})))
    expect(html).toContain('run-group-head is-fresh')
    expect(html).toContain('Just started')
    expect(html.match(/run-in-group is-fresh/g)).toHaveLength(2)
    expect(html).not.toMatch(/ · <\/span>/)
  })

  it('leaves out who started a request when nobody is named', () => {
    const html = renderToStaticMarkup(React.createElement(QueryClientProvider, {client: new QueryClient()},
      React.createElement(RunsTable, {runs: [run('a', 'r1'), run('c', 'r1')], onSelect: () => undefined})))
    expect(html).not.toMatch(/ · (<!-- -->)?<\/span>/)
    const named = renderToStaticMarkup(React.createElement(QueryClientProvider, {client: new QueryClient()},
      React.createElement(RunsTable, {runs: [{...run('a', 'r1'), triggeredBy: 'ann@x'}, run('c', 'r1')], onSelect: () => undefined})))
    expect(named).toContain(' · ann@x')
  })

  it('knows when a just-started request is over', () => {
    expect(requestFinished([run('a', 'r1'), run('b', 'r1')], 'r1')).toBe(false)
    expect(requestFinished([{...run('a', 'r1'), status: 'succeeded'}, {...run('b', 'r1'), status: 'failed'}, run('c')], 'r1')).toBe(true)
    expect(requestFinished([run('c')], 'r1')).toBe(false)
  })

  it('keeps a request together where its newest run is', () => {
    const groups = groupRuns([run('a', 'r1'), run('b'), run('c', 'r1'), run('d', 'r2')])
    expect(groups.map((g) => g.map((r) => r.name))).toEqual([['a', 'c'], ['b'], ['d']])
  })
})

describe('other actions', () => {
  it('builds the scheduled-job and collect requests', () => {
    expect(otherActionRequest('cronjob', {cronJob: 'tvdb-sync', target: 'anime', pages: 0, concurrency: 1}, false))
      .toEqual({kind: 'cronjob', cronJob: 'tvdb-sync', force: false})
    expect(otherActionRequest('collect', {cronJob: '', target: 'manga', pages: 40, concurrency: 3}, true))
      .toEqual({kind: 'collect', target: 'manga', concurrency: 3, force: true, pages: 40})
    expect(otherActionRequest('collect', {cronJob: '', target: 'anime', pages: 40, concurrency: 9}, false))
      .toEqual({kind: 'collect', target: 'anime', concurrency: 5, force: false})
    expect(otherActionRequest('collect', {cronJob: '', target: 'manga', pages: 99999, concurrency: 1}, false).pages).toBe(1700)
  })
  it('shows commands without the init wrapper', () => {
    expect(commandLine(['/sbin/tini', '--', 'anime-scraper', 'sync'])).toBe('anime-scraper sync')
    expect(commandLine(['./main', 'sync'])).toBe('./main sync')
    expect(commandLine(['/sbin/tini', '--', '/bin/sh', '-c', 'anime-scraper collect && anime-scraper scrape']))
      .toBe('anime-scraper collect && anime-scraper scrape')
  })
})
