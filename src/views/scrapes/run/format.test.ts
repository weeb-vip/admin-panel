import {describe, expect, it} from 'vitest'
import {ScrapeItem} from '../../../services/api/scrapes'
import {itemTitle, KIND_LABEL, kindLabel} from './format'

describe('kind labels for sync items', () => {
  it('names AniList, MangaDex and MangaUpdates titles', () => {
    expect(kindLabel('anilist')).toBe('AniList title')
    expect(kindLabel('mangadex')).toBe('MangaDex title')
    expect(KIND_LABEL.mangadex.many).toBe('MangaDex titles')
    expect(kindLabel('mangaupdates')).toBe('MangaUpdates series')
    expect(KIND_LABEL.mangaupdates.many).toBe('MangaUpdates series')
  })

  it('falls back to the raw kind for one it does not know', () => {
    expect(kindLabel('kitsu' as never)).toBe('kitsu')
  })

  it('titles a sync item by its label', () => {
    const item = {kind: 'mangaupdates', label: 'Berserk', url: 'https://www.mangaupdates.com/series/55099564912'} as ScrapeItem
    expect(itemTitle(item)).toBe('Berserk')
  })
})
