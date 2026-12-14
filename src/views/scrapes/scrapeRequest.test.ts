import {describe, expect, it} from 'vitest'
import {ScrapeSource, SourceCatalog} from '../../services/api/scrapes'
import registry from './fixtures/sources.json'
import {
  buildScrapeRequest,
  clampInt,
  clampYear,
  seedValues,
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
  allNewOffered,
  SINCE_ALL,
  sinceDays,
  sinceValue,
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
    const rows = sourceRows(catalog, state({media: 'manga', scope: 'updated', picked: {mal: true, anilist: true}}))
    const mal = rows.find((r) => r.source.id === 'mal')!
    expect(mal.reason).toBe('MyAnimeList has no change feed, and its new-links scrape is anime only')
    expect(mal.checked).toBe(false)
    expect(rows.find((r) => r.source.id === 'tvdb')!.reason).toBe('TheTVDB has no manga')
    const anilist = rows.find((r) => r.source.id === 'anilist')!
    expect(anilist.checked).toBe(true)
    expect(anilist.note).toMatch(/AniList changed/)
  })

  it('offers MAL recently updated for anime as the new-links scrape', () => {
    const mal = sourceRows(catalog, state({scope: 'updated'})).find((r) => r.source.id === 'mal')!
    expect(mal.reason).toBe('')
    expect(mal.note).toMatch(/links were collected in the window \(MyAnimeList has no change feed\)/)
  })

  it('keeps a ticked source ticked across a choice it cannot do', () => {
    let s = state({media: 'manga', scope: 'catalog', picked: {mal: true, anilist: true}})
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
        {id: 'mal', options: {concurrency: 1}},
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

describe('values', () => {
  it('always sends the main page, and never an empty data list', () => {
    const s = state({scope: 'catalog', picked: {mal: true}, values: {data: []}})
    expect(buildScrapeRequest(catalog, s).sources[0].options!.data).toEqual(['main'])
    const t = state({scope: 'catalog', picked: {mal: true}, values: {data: ['characters', 'episodes']}})
    expect(buildScrapeRequest(catalog, t).sources[0].options!.data).toBeUndefined()
  })

  it('takes every data part by default and sends none for the full set', () => {
    const s = state({scope: 'catalog', picked: {mal: true}})
    expect(s.values.data).toEqual(['main', 'characters', 'episodes'])
    expect(buildScrapeRequest(catalog, s).sources[0].options).toEqual({concurrency: 1})
    const manga = pickMedia(catalog, s, 'manga')
    expect(buildScrapeRequest(catalog, manga).sources[0].options).toEqual({concurrency: 1})
    const narrowed = {...s, values: {...s.values, data: ['main', 'episodes']}}
    expect(buildScrapeRequest(catalog, narrowed).sources[0].options!.data).toEqual(['main', 'episodes'])
  })

  it('keeps an anime-only data part through a switch to manga and back', () => {
    const s = state({scope: 'catalog', picked: {mal: true}, values: {data: ['main', 'episodes']}})
    const manga = pickMedia(catalog, s, 'manga')
    expect(buildScrapeRequest(catalog, manga).sources[0].options!.data).toEqual(['main']) // narrowed only when sent
    expect(manga.values.data).toEqual(['main', 'episodes'])
    const back = pickMedia(catalog, manga, 'anime')
    expect(buildScrapeRequest(catalog, back).sources[0].options!.data).toEqual(['main', 'episodes'])
  })

  it('clamps numbers to the option range, and junk to the default', () => {
    const opt = {min: 1, max: 5, default: 1}
    expect(clampInt(0, opt)).toBe(1)
    expect(clampInt(50, opt)).toBe(5)
    expect(clampInt(NaN, opt)).toBe(1)
    expect(clampInt('', {min: 0, max: 10, default: 3})).toBe(3)
    expect(clampInt('7.9', opt)).toBe(5)
    expect(clampInt(undefined, {min: 2, default: undefined as unknown as number})).toBe(2)
    for (const concurrency of [0, 50, NaN]) {
      const s = state({scope: 'catalog', picked: {mal: true}, values: {concurrency}})
      const sent = buildScrapeRequest(catalog, s).sources[0].options!.concurrency as number
      expect(sent).toBeGreaterThanOrEqual(1)
      expect(sent).toBeLessThanOrEqual(5)
    }
    const s = state({scope: 'catalog', picked: {anilist: true}, values: {limit: -3}})
    expect(buildScrapeRequest(catalog, s).sources[0].options!.limit).toBe(0)
  })

  it('keeps the year in range', () => {
    expect(clampYear(catalog, 1800)).toBe(catalog.years.min)
    expect(clampYear(catalog, 99999)).toBe(catalog.years.max)
    const s = state({scope: 'year', picked: {anilist: true}, year: 3000})
    expect(buildScrapeRequest(catalog, s).scope.year).toBe(catalog.years.max)
  })

  it('seeds the shown values so every source is sent the same one', () => {
    const s = initialState(catalog, winter)
    expect(s.values).toMatchObject({data: ['main', 'characters', 'episodes'], concurrency: 1, limit: 0, dryRun: false})
    const later = seedValues(catalog, {...s, scope: 'catalog', picked: {anilist: true}})
    expect(later.values.includeMatched).toBe(false)
    expect(seedValues(catalog, later)).toBe(later)
  })

  it('merges a shared option: tightest range, one value for all', () => {
    const tight: ScrapeSource = {...kitsu, id: 'tight', label: 'Tight',
      options: [{id: 'limit', label: 'At most … titles per source (0 = no cap)', type: 'int', default: 0, min: 1, max: 100}]}
    const cat: SourceCatalog = {...catalog, sources: [...catalog.sources, tight]}
    const s = seedValues(cat, {...initialState(cat, winter), picked: {anilist: true, tight: true}})
    const limit = visibleOptions(cat, s).find((o) => o.option.id === 'limit')!
    expect(limit.option).toMatchObject({min: 1, max: 100, default: 1})
    expect(limit.sources.map((x) => x.id)).toEqual(['anilist', 'tight'])
    const body = buildScrapeRequest(cat, {...s, values: {...s.values, limit: 500}})
    expect(body.sources.map((x) => x.options!.limit)).toEqual([100, 100])
  })
})

describe('the Recently updated window', () => {
  const updated = (patch: Partial<RequestFormState> = {}) => state({scope: 'updated', picked: {mal: true, anilist: true}, ...patch})

  it('takes the registry presets and any day count in range', () => {
    expect(catalog.since).toEqual({minDays: 1, maxDays: 365, presets: [1, 7, 30, 90]})
    expect(sinceDays('45d')).toBe(45)
    expect(sinceDays(SINCE_ALL)).toBeNull()
    expect(buildScrapeRequest(catalog, updated({since: '90d'})).scope).toEqual({type: 'updated', since: '90d'})
    expect(buildScrapeRequest(catalog, updated({since: '45d'})).scope.since).toBe('45d')
    expect(sinceValue(catalog, '900d')).toBe('365d')
    expect(sinceValue(catalog, '0d')).toBe('1d')
    expect(sinceValue(catalog, 'junk')).toBe('7d')
  })

  it('offers all new where the registry allows it, and only to those sources', () => {
    expect(allNewOffered(catalog, 'anime')).toBe(true)
    expect(allNewOffered(catalog, 'manga')).toBe(false)
    const s = updated({since: SINCE_ALL})
    expect(liveSources(catalog, s).map((x) => x.id)).toEqual(['mal'])
    expect(sourceRows(catalog, s).find((r) => r.source.id === 'anilist')).toMatchObject({
      checked: false, reason: 'Needs a window of days, not all new',
    })
    expect(buildScrapeRequest(catalog, s)).toMatchObject({scope: {type: 'updated', since: 'all'}, sources: [{id: 'mal'}]})
    expect(liveSources(catalog, updated({since: '7d'})).map((x) => x.id)).toEqual(['mal', 'anilist'])
  })
})
