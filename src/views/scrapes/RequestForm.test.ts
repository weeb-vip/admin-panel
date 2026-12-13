import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {describe, expect, it} from 'vitest'
import {ScrapeRequest, ScrapeRun, SourceCatalog} from '../../services/api/scrapes'
import registry from './fixtures/sources.json'
import RequestForm from './RequestForm'
import {initialState} from './scrapeRequest'
import RunsTable, {groupRuns} from './RunsTable'
import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {otherActionRequest} from './OtherActions'
import {commandLine, planIsStale} from './StartScrape'

const catalog = registry as unknown as SourceCatalog
const winter = new Date(2026, 11, 13)

const render = (cat: SourceCatalog, patch = {}) =>
  // createElement rather than JSX: vitest runs React's production build,
  // which has no jsxDEV.
  renderToStaticMarkup(React.createElement(RequestForm, {
    catalog: cat, state: {...initialState(cat, winter), ...patch}, onChange: () => undefined, footer: null,
  }))

describe('RequestForm', () => {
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
    expect(planIsStale(req('7d'), req('7d'), false)).toBe(false)
    expect(planIsStale(req('7d'), req('1d'), false)).toBe(true)
    expect(planIsStale(req('7d'), req('7d'), true)).toBe(true)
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
  })
  it('shows commands without the init wrapper', () => {
    expect(commandLine(['/sbin/tini', '--', 'anime-scraper', 'sync'])).toBe('anime-scraper sync')
    expect(commandLine(['./main', 'sync'])).toBe('./main sync')
    expect(commandLine(['/sbin/tini', '--', '/bin/sh', '-c', 'anime-scraper collect && anime-scraper scrape']))
      .toBe('anime-scraper collect && anime-scraper scrape')
  })
})
