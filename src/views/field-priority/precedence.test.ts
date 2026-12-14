import {describe, expect, it} from 'vitest'
import {KindPrecedence} from '../../services/api/catalog'
import {
  addSource, canRemove, changedFields, describeList, draftsFrom, isDraftDefault, moveSource, neverWins, removeSource,
  saveBody,
} from './precedence'

const sources = [
  {source: 'anilist', label: 'AniList'},
  {source: 'myanimelist', label: 'MyAnimeList'},
  {source: 'kitsu', label: 'Kitsu'},
]

const kind: KindPrecedence = {
  kind: 'anime', label: 'Anime', sources,
  fields: [
    {field: 'title_en', column: 'title_en', label: 'English title', type: 'text',
      sources: ['anilist', 'myanimelist', 'kitsu'], defaultSources: ['anilist', 'myanimelist', 'kitsu'], isDefault: true},
    {field: 'episodes', column: 'episodes', label: 'Episodes', type: 'number',
      sources: ['myanimelist', 'anilist'], defaultSources: ['myanimelist', 'anilist'], isDefault: true},
    {field: 'image', column: 'image_url', label: 'Cover image', type: 'image', resolution: true,
      sources: null, defaultSources: null, isDefault: true},
  ],
}

describe('moveSource', () => {
  const list = ['a', 'b', 'c']
  it('moves up, down and by drag', () => {
    expect(moveSource(list, 1, 0)).toEqual(['b', 'a', 'c'])
    expect(moveSource(list, 0, 1)).toEqual(['b', 'a', 'c'])
    expect(moveSource(list, 0, 2)).toEqual(['b', 'c', 'a'])
    expect(moveSource(list, 2, 0)).toEqual(['c', 'a', 'b'])
  })
  it('clamps and ignores no-ops', () => {
    expect(moveSource(list, 0, -1)).toEqual(['a', 'b', 'c'])
    expect(moveSource(list, 2, 3)).toEqual(['a', 'b', 'c'])
    expect(moveSource(list, 1, 1)).toBe(list)
    expect(moveSource(list, 5, 0)).toBe(list)
  })
})

describe('adding and removing', () => {
  it('adds last, once', () => {
    expect(addSource(['anilist'], 'kitsu')).toEqual(['anilist', 'kitsu'])
    expect(addSource(['anilist'], 'anilist')).toEqual(['anilist'])
  })
  it('never empties a list', () => {
    expect(removeSource(['anilist', 'kitsu'], 'anilist')).toEqual(['kitsu'])
    expect(removeSource(['kitsu'], 'kitsu')).toEqual(['kitsu'])
    expect(canRemove(['kitsu'])).toBe(false)
  })
  it('lists the sources that never win', () => {
    expect(neverWins(sources, ['anilist']).map((s) => s.source)).toEqual(['myanimelist', 'kitsu'])
  })
})

describe('changes', () => {
  it('reports only changed fields, in page order, and skips the image', () => {
    const drafts = draftsFrom(kind)
    expect(drafts).toEqual({title_en: ['anilist', 'myanimelist', 'kitsu'], episodes: ['myanimelist', 'anilist']})
    expect(changedFields(kind, drafts)).toEqual([])

    drafts.episodes = ['anilist', 'myanimelist']
    drafts.title_en = removeSource(drafts.title_en, 'kitsu')
    const changes = changedFields(kind, drafts)
    expect(changes.map((c) => c.field)).toEqual(['title_en', 'episodes'])
    expect(saveBody(changes)).toEqual({title_en: ['anilist', 'myanimelist'], episodes: ['anilist', 'myanimelist']})
    expect(describeList(sources, changes[1].before)).toBe('MyAnimeList → AniList')
  })
  it('knows a draft equal to the default', () => {
    expect(isDraftDefault(kind.fields[1], ['myanimelist', 'anilist'])).toBe(true)
    expect(isDraftDefault(kind.fields[1], ['anilist', 'myanimelist'])).toBe(false)
  })
})
