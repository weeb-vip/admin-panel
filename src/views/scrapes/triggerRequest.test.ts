import {describe, expect, it} from 'vitest'
import {buildTriggerRequest, extraCrawls, TriggerFormState} from './triggerRequest'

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
