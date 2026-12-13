import {describe, expect, it} from 'vitest'
import {buildTriggerRequest, extraCrawls, TriggerFormState, usesConcurrency} from './triggerRequest'

const form = (over: Partial<TriggerFormState>): TriggerFormState => ({
  kind: 'seasonal',
  season: 'WINTER',
  year: 2027,
  scope: 'all',
  days: 0,
  titles: '',
  characters: true,
  episodes: true,
  target: 'anime',
  pages: 0,
  cronJob: 'anime-scraper',
  concurrency: 1,
  aniMode: 'season',
  aniIds: '',
  aniDays: 7,
  aniLimit: 0,
  dryRun: false,
  ...over,
})

describe('extraCrawls', () => {
  it('offers manga only characters', () => {
    expect(extraCrawls('manga')).toEqual(['characters'])
    expect(extraCrawls('anime')).toEqual(['characters', 'episodes'])
    expect(extraCrawls('collect')).toEqual([])
    expect(extraCrawls('cronjob')).toEqual([])
  })
})

describe('buildTriggerRequest', () => {
  it('sends no data for a manga scrape with characters, meaning everything', () => {
    expect(buildTriggerRequest(form({kind: 'manga'}), false))
      .toEqual({kind: 'manga', force: false, concurrency: 1, scope: 'all'})
  })

  it('sends main only for a manga scrape without characters', () => {
    expect(buildTriggerRequest(form({kind: 'manga', characters: false, scope: 'titles', titles: '2\nhttps://myanimelist.net/manga/13'}), true))
      .toEqual({kind: 'manga', force: true, concurrency: 1, scope: 'titles', data: ['main'], titles: ['2', 'https://myanimelist.net/manga/13']})
  })

  it('ignores the episodes box for manga', () => {
    expect(buildTriggerRequest(form({kind: 'manga', episodes: false}), false).data).toBeUndefined()
  })

  it('limits anime crawls as before', () => {
    expect(buildTriggerRequest(form({kind: 'anime', episodes: false}), false).data).toEqual(['main', 'characters'])
    expect(buildTriggerRequest(form({kind: 'seasonal', characters: false, episodes: false}), false).data).toEqual(['main'])
    expect(buildTriggerRequest(form({kind: 'year'}), false).data).toBeUndefined()
  })

  it('never sends data for collect or scheduled jobs', () => {
    expect(buildTriggerRequest(form({kind: 'collect', characters: false}), false).data).toBeUndefined()
    expect(buildTriggerRequest(form({kind: 'cronjob', characters: false}), false))
      .toEqual({kind: 'cronjob', force: false, cronJob: 'anime-scraper'})
  })
})

describe('buildTriggerRequest for an AniList sync', () => {
  const anilist = (over: Partial<TriggerFormState>) => form({
    kind: 'anilist', aniMode: 'season', aniIds: '', aniDays: 7, aniLimit: 0, dryRun: false, ...over,
  })

  it('sends a season, and no concurrency or data', () => {
    expect(buildTriggerRequest(anilist({characters: false, concurrency: 3}), false))
      .toEqual({kind: 'anilist', force: false, target: 'anime', mode: 'season', season: 'WINTER', year: 2027})
  })

  it('splits pasted ids and URLs', () => {
    expect(buildTriggerRequest(anilist({target: 'manga', aniMode: 'ids', aniIds: '30002, https://anilist.co/manga/30013\n\n 21 '}), true))
      .toEqual({kind: 'anilist', force: true, target: 'manga', mode: 'ids', titles: ['30002', 'https://anilist.co/manga/30013', '21']})
  })

  it('sends the updated window in days, a cap and a dry run', () => {
    expect(buildTriggerRequest(anilist({aniMode: 'updated', aniDays: 14, aniLimit: 500, dryRun: true}), false))
      .toEqual({kind: 'anilist', force: false, target: 'anime', mode: 'updated', updatedSince: '14d', limit: 500, dryRun: true})
  })

  it('leaves out a zero cap and an unticked dry run', () => {
    const req = buildTriggerRequest(anilist({aniMode: 'updated'}), false)
    expect(req.limit).toBeUndefined()
    expect(req.dryRun).toBeUndefined()
  })

  it('does not use the concurrency choice', () => {
    expect(usesConcurrency('anilist')).toBe(false)
    expect(usesConcurrency('cronjob')).toBe(false)
    expect(usesConcurrency('seasonal')).toBe(true)
  })
})
