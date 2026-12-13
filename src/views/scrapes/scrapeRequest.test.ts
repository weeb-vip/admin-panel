import {describe, expect, it} from 'vitest'
import {ScrapeSource, SourceCatalog} from '../../services/api/scrapes'
import registry from './fixtures/sources.json'
import {
  buildScrapeRequest,
  dryRunWarning,
  initialState,
  liveSources,
  pickMedia,
  RequestFormState,
  scopeOff,
  sourceRows,
  startLabel,
  visibleOptions,
  whyNot,
} from './scrapeRequest'

// fixtures/sources.json is scraper-api's GET /api/scrapes/sources.
const catalog = registry as unknown as SourceCatalog
const winter = new Date(2026, 11, 13) // December: the next season is Winter 2027

const state = (patch: Partial<RequestFormState> = {}): RequestFormState => ({...initialState(catalog, winter), ...patch})

// A source the panel has never heard of: the form must take it as it is.
const kitsu: ScrapeSource = {
  id: 'kitsu',
  label: 'Kitsu',
  description: 'A source added to the registry after the form was written.',
  exclusive: false,
  titleFormats: 'Kitsu URLs',
  media: [
    {media: 'anime', supported: true, scopes: [
      {scope: 'season', supported: true, note: 'One season on Kitsu.'},
      {scope: 'year', supported: false, reason: "Kitsu can't list by year"},
      {scope: 'ids', supported: true, note: 'The pasted titles.'},
      {scope: 'updated', supported: true, note: 'Recently changed.'},
      {scope: 'catalog', supported: true, note: 'Our titles.'},
      {scope: 'all', supported: false, reason: "Too large for Kitsu's API"},
    ]},
    {media: 'manga', supported: false, reason: 'Kitsu manga is not wired up'},
  ],
  options: [
    {id: 'dryRun', label: 'Dry run — show changes, write nothing', type: 'bool', default: false},
    {id: 'perMinute', label: 'Requests a minute', type: 'int', default: 30, min: 1, max: 60},
  ],
}
const withKitsu: SourceCatalog = {...catalog, sources: [...catalog.sources, kitsu]}

describe('the registry rules', () => {
  it('starts on the upcoming season with the sources that can do it', () => {
    const s = initialState(catalog, winter)
    expect(s).toMatchObject({media: 'anime', scope: 'season', season: 'WINTER', year: 2027})
    expect(liveSources(catalog, s).map((x) => x.id)).toEqual(['mal', 'anilist'])
    expect(startLabel(2)).toBe('Start 2 runs')
  })

  it('turns a season off for manga, with the reason', () => {
    expect(scopeOff(catalog, 'manga', 'season')).toBe('Seasons are anime only')
    expect(scopeOff(catalog, 'anime', 'season')).toBe('')
    expect(scopeOff(catalog, 'manga', 'year')).toBe('') // AniList can do a year of manga
  })

  it('moves a season to the titles we have when switching to manga', () => {
    const s = pickMedia(catalog, state({scope: 'season'}), 'manga')
    expect(s.scope).toBe('catalog')
    expect(pickMedia(catalog, state({scope: 'ids'}), 'manga').scope).toBe('ids') // other scopes stay
  })

  it('disables a source that cannot do the choice and says why', () => {
    const rows = sourceRows(catalog, state({media: 'anime', scope: 'updated', picked: {mal: true, anilist: true}}))
    const mal = rows.find((r) => r.source.id === 'mal')!
    expect(mal.reason).toBe('MyAnimeList has no "recently changed" list')
    expect(mal.checked).toBe(false)
    expect(rows.find((r) => r.source.id === 'mangadex')!.reason).toBe('MangaDex has no anime')
    const anilist = rows.find((r) => r.source.id === 'anilist')!
    expect(anilist.checked).toBe(true)
    expect(anilist.note).toMatch(/AniList changed/)
  })

  it('keeps a ticked source ticked across a choice it cannot do', () => {
    let s = state({picked: {mal: true, anilist: true}})
    s = {...s, scope: 'updated'}
    expect(liveSources(catalog, s).map((x) => x.id)).toEqual(['anilist'])
    s = {...s, scope: 'catalog'}
    expect(liveSources(catalog, s).map((x) => x.id)).toEqual(['mal', 'anilist'])
  })

  it('whyNot reads the registry only', () => {
    expect(whyNot(kitsu, 'manga', 'ids')).toBe('Kitsu manga is not wired up')
    expect(whyNot(kitsu, 'anime', 'all')).toBe("Too large for Kitsu's API")
    expect(whyNot(kitsu, 'anime', 'season')).toBe('')
  })
})

describe('options', () => {
  it('shows one control per option, labelled with the sources that take it', () => {
    const s = state({media: 'manga', scope: 'catalog', picked: {mal: true, anilist: true, mangadex: true, mangaupdates: true}})
    const opts = visibleOptions(catalog, s).map((o) => [o.option.id, o.sources.map((x) => x.label)])
    expect(opts).toEqual([
      ['data', ['MyAnimeList']],
      ['concurrency', ['MyAnimeList']],
      ['includeMatched', ['AniList']],
      ['limit', ['AniList', 'MangaDex', 'MangaUpdates']],
      ['dryRun', ['AniList', 'MangaDex', 'MangaUpdates']],
      ['maxRead', ['MangaDex', 'MangaUpdates']],
    ])
  })

  it('hides an option outside its scope', () => {
    const ids = visibleOptions(catalog, state({scope: 'season', picked: {anilist: true}})).map((o) => o.option.id)
    expect(ids).not.toContain('includeMatched')
  })

  it('warns when a dry run would not cover every source', () => {
    const s = state({picked: {mal: true, anilist: true}, values: {dryRun: true}})
    expect(dryRunWarning(catalog, s)).toBe('MyAnimeList has no dry run: its run would write for real.')
    expect(dryRunWarning(catalog, {...s, picked: {anilist: true}})).toBe('')
    expect(dryRunWarning(catalog, {...s, values: {}})).toBe('')
  })
})

describe('the request body', () => {
  it('a season from MAL and AniList', () => {
    expect(buildScrapeRequest(catalog, state())).toEqual({
      media: 'anime',
      scope: {type: 'season', season: 'WINTER', year: 2027},
      sources: [
        {id: 'mal', options: {data: ['main', 'characters'], concurrency: 1}},
        {id: 'anilist', options: {limit: 0, dryRun: false}},
      ],
    })
  })

  it('sends only the fields the scope needs', () => {
    const s = state({scope: 'updated', since: '30d', picked: {anilist: true}, values: {limit: 200, dryRun: true}})
    expect(buildScrapeRequest(catalog, s, true)).toEqual({
      media: 'anime',
      scope: {type: 'updated', since: '30d'},
      sources: [{id: 'anilist', options: {limit: 200, dryRun: true}}],
      force: true,
    })
  })

  it('pastes titles for every source and lets the API route them', () => {
    const s = state({media: 'manga', scope: 'ids', titles: 'https://myanimelist.net/manga/2\n https://anilist.co/manga/30002, x',
      picked: {mal: true, anilist: true}})
    expect(buildScrapeRequest(catalog, s).scope).toEqual({type: 'ids', titles: ['https://myanimelist.net/manga/2', 'https://anilist.co/manga/30002', 'x']})
  })

  it('narrows MAL data parts to the media', () => {
    const s = state({media: 'manga', scope: 'catalog', picked: {mal: true}, values: {data: ['main', 'episodes']}})
    expect(buildScrapeRequest(catalog, s).sources).toEqual([{id: 'mal', options: {data: ['main'], concurrency: 1}}])
  })

  it('sends includeMatched only for the titles we have', () => {
    const s = state({media: 'manga', scope: 'catalog', picked: {anilist: true}, values: {includeMatched: true}})
    expect(buildScrapeRequest(catalog, s).sources[0].options).toEqual({includeMatched: true, limit: 0, dryRun: false})
    expect(buildScrapeRequest(catalog, {...s, scope: 'all'}).sources[0].options).toEqual({limit: 0, dryRun: false})
  })

  it('a source with no options sends none', () => {
    const s = state({scope: 'catalog', picked: {tvdb: true}})
    expect(buildScrapeRequest(catalog, s).sources).toEqual([{id: 'tvdb', options: {deriveAll: false}}])
  })
})

describe('a new source needs no form change', () => {
  it('is offered, ticked, given its options and sent', () => {
    let s = initialState(withKitsu, winter)
    expect(liveSources(withKitsu, s).map((x) => x.id)).toEqual(['mal', 'anilist', 'kitsu'])
    const rows = sourceRows(withKitsu, s)
    expect(rows.map((r) => r.source.label)).toContain('Kitsu')

    s = {...s, picked: {kitsu: true}, values: {dryRun: true, perMinute: 45}}
    expect(visibleOptions(withKitsu, s).map((o) => o.option.id)).toEqual(['dryRun', 'perMinute'])
    expect(buildScrapeRequest(withKitsu, s)).toEqual({
      media: 'anime',
      scope: {type: 'season', season: 'WINTER', year: 2027},
      sources: [{id: 'kitsu', options: {dryRun: true, perMinute: 45}}],
    })

    s = {...s, scope: 'year'}
    expect(sourceRows(withKitsu, s).find((r) => r.source.id === 'kitsu')!.reason).toBe("Kitsu can't list by year")
    expect(buildScrapeRequest(withKitsu, s).sources).toEqual([])
  })
})
