import {beforeEach, describe, expect, it, vi} from 'vitest'

vi.mock('./admin', () => ({call: vi.fn()}))

import {call} from './admin'
import {
  changeMessage,
  createInput,
  formFromSource,
  formFromTag,
  ignoreSourceTag,
  listUnmapped,
  mapSourceTag,
  remapAlias,
  retaggedText,
  slugify,
  sourceLabel,
  TagAliasChange,
  TaxonomyTag,
  UnmappedTagPage,
  updateInput,
  validateTagForm,
  withoutRow,
} from './tags'

const mockCall = vi.mocked(call)

const tag = (over: Partial<TaxonomyTag> = {}): TaxonomyTag => ({
  id: '1',
  slug: 'isekai',
  name: 'Isekai',
  category: 'theme',
  description: null,
  isAdult: false,
  parentSlug: 'fantasy',
  aliasCount: 2,
  titleCount: 40,
  createdAt: '2026-12-13T00:00:00Z',
  updatedAt: '2026-12-13T00:00:00Z',
  ...over,
})

describe('slugify', () => {
  it('makes lowercase kebab-case', () => {
    expect(slugify('Slice of Life')).toBe('slice-of-life')
    expect(slugify("  Boys' Love ")).toBe('boys-love')
    expect(slugify('Sci-Fi / Mecha')).toBe('sci-fi-mecha')
    expect(slugify('4-koma')).toBe('4-koma')
  })

  it('drops accents and anything else', () => {
    expect(slugify('Pokémon')).toBe('pokemon')
    expect(slugify('魔法少女')).toBe('')
    expect(slugify('--Ecchi!!--')).toBe('ecchi')
  })

  it('stays within 100 characters without a trailing hyphen', () => {
    const s = slugify('a'.repeat(99) + ' b')
    expect(s.length).toBeLessThanOrEqual(100)
    expect(s.endsWith('-')).toBe(false)
  })
})

describe('formFromSource', () => {
  it('prefills from the source tag', () => {
    expect(formFromSource({name: ' Iyashikei ', sourceKey: 'tag:99'})).toEqual({
      slug: 'iyashikei', name: 'Iyashikei', category: 'theme', isAdult: false, parentSlug: '', description: '',
    })
  })

  it('takes genre from a genre key', () => {
    expect(formFromSource({name: 'Action', sourceKey: 'genre:action'}).category).toBe('genre')
  })
})

describe('validateTagForm', () => {
  const ok = {slug: 'slice-of-life', name: 'Slice of life', category: 'genre', isAdult: false, parentSlug: '', description: ''}

  it('passes a good form', () => {
    expect(validateTagForm(ok)).toEqual({})
  })

  it('checks the slug like the server does', () => {
    for (const slug of ['Slice', 'slice of life', 'slice--life', '-slice', 'slice-', 'slice_life', '']) {
      expect(validateTagForm({...ok, slug}).slug, slug).toBeTruthy()
    }
    expect(validateTagForm({...ok, slug: 'x'.repeat(101)}).slug).toBeTruthy()
  })

  it('needs a name and a known category', () => {
    expect(validateTagForm({...ok, name: '  '}).name).toBeTruthy()
    expect(validateTagForm({...ok, category: 'vibe'}).category).toBeTruthy()
  })

  it('refuses the tag as its own parent', () => {
    expect(validateTagForm({...ok, parentSlug: 'slice-of-life'}, 'slice-of-life').parentSlug).toBeTruthy()
    expect(validateTagForm({...ok, parentSlug: 'drama'}, 'slice-of-life')).toEqual({})
  })
})

describe('createInput', () => {
  it('trims and turns blanks into null', () => {
    expect(createInput({slug: ' isekai ', name: ' Isekai ', category: 'theme', isAdult: true, parentSlug: ' ', description: ''}))
      .toEqual({slug: 'isekai', name: 'Isekai', category: 'theme', isAdult: true, parentSlug: null, description: null})
  })
})

describe('updateInput', () => {
  it('is empty when nothing changed', () => {
    expect(updateInput(tag(), formFromTag(tag()))).toEqual({})
  })

  it('sends only what changed', () => {
    const form = {...formFromTag(tag()), name: 'Isekai ', isAdult: true, description: 'Another world'}
    expect(updateInput(tag(), form)).toEqual({isAdult: true, description: 'Another world'})
  })

  it('sends null to clear the parent or description', () => {
    const t = tag({description: 'Old'})
    expect(updateInput(t, {...formFromTag(t), parentSlug: '', description: '  '}))
      .toEqual({parentSlug: null, description: null})
  })
})

describe('messages', () => {
  const change = (over: Partial<TagAliasChange> = {}): TagAliasChange => ({
    source: 'anilist', sourceKey: 'tag:23', tag: tag(), ignored: false, retaggedTitles: 12, ...over,
  })

  it('counts titles', () => {
    expect(retaggedText(0)).toBe('Retagged 0 titles')
    expect(retaggedText(1)).toBe('Retagged 1 title')
    expect(retaggedText(1234)).toBe(`Retagged ${(1234).toLocaleString()} titles`)
  })

  it('says what happened', () => {
    expect(changeMessage(change(), 'Isekai')).toBe('Mapped “Isekai” to Isekai. Retagged 12 titles.')
    expect(changeMessage(change(), 'Isekai', true)).toBe('Created Isekai and mapped “Isekai” to it. Retagged 12 titles.')
    expect(changeMessage(change({ignored: true, tag: null, retaggedTitles: 1}), 'Award winning'))
      .toBe('Ignoring “Award winning”. Retagged 1 title.')
  })

  it('names sources', () => {
    expect(sourceLabel('anilist')).toBe('AniList')
    expect(sourceLabel('newsource')).toBe('newsource')
  })
})

describe('withoutRow', () => {
  const page: UnmappedTagPage = {
    items: [
      {source: 'anilist', sourceKey: 'tag:23', name: 'Isekai', firstSeen: '', lastSeen: '', seenCount: 9, example: null},
      {source: 'kitsu', sourceKey: 'tag:23', name: 'Magic', firstSeen: '', lastSeen: '', seenCount: 2, example: null},
    ],
    total: 30, page: 1, perPage: 50,
  }

  it('drops the row and one from the total', () => {
    const next = withoutRow(page, {source: 'anilist', sourceKey: 'tag:23'})!
    expect(next.items.map((i) => i.source)).toEqual(['kitsu'])
    expect(next.total).toBe(29)
  })

  it('leaves a page without the row alone', () => {
    expect(withoutRow(page, {source: 'mangadex', sourceKey: 'tag:23'})).toBe(page)
    expect(withoutRow(undefined, {source: 'anilist', sourceKey: 'tag:23'})).toBeUndefined()
  })
})

describe('requests', () => {
  beforeEach(() => {
    mockCall.mockReset()
  })

  it('sends blank filters as null', async () => {
    mockCall.mockResolvedValue({unmappedTags: {items: [], total: 0, page: 2, perPage: 50}})
    await listUnmapped('', '  ', 2)
    expect(mockCall.mock.calls[0][1]).toEqual({source: null, search: null, page: 2, perPage: 50})
  })

  it('maps to a tag', async () => {
    mockCall.mockResolvedValue({mapSourceTag: {retaggedTitles: 3}})
    expect((await mapSourceTag('anilist', 'tag:23', 'isekai')).retaggedTitles).toBe(3)
    expect(mockCall.mock.calls[0][0]).toContain('mapSourceTag(')
    expect(mockCall.mock.calls[0][1]).toEqual({source: 'anilist', sourceKey: 'tag:23', tagSlug: 'isekai'})
  })

  it('ignores with a note, or none', async () => {
    mockCall.mockResolvedValue({ignoreSourceTag: {retaggedTitles: 0}})
    await ignoreSourceTag('myanimelist', 'anime:99', ' award ')
    await ignoreSourceTag('myanimelist', 'anime:99', '')
    expect(mockCall.mock.calls[0][1]).toEqual({source: 'myanimelist', sourceKey: 'anime:99', note: 'award'})
    expect(mockCall.mock.calls[1][1]).toEqual({source: 'myanimelist', sourceKey: 'anime:99', note: null})
  })

  it('remaps to a tag or to ignored, never both', async () => {
    mockCall.mockResolvedValue({remapAlias: {retaggedTitles: 5}})
    await remapAlias('kitsu', 'category:5', 'romance')
    await remapAlias('kitsu', 'category:5', null, 'too vague')
    expect(mockCall.mock.calls[0][1]).toEqual({source: 'kitsu', sourceKey: 'category:5', tagSlug: 'romance'})
    expect(mockCall.mock.calls[1][1]).toEqual({source: 'kitsu', sourceKey: 'category:5', ignore: true, note: 'too vague'})
  })
})
