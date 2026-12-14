import {describe, expect, it} from 'vitest'
import {Candidate, TitleField} from '../../services/api/catalog'
import {age, candidateNote, canUse, httpUrl, nextPickText} from './fields'

const cand = (over: Partial<Candidate>): Candidate => ({
  source: 'anilist', label: 'AniList', rank: 1, listed: true, stale: false, hasRecord: true,
  value: {value: 'X', display: 'X'}, matchesCurrent: false, ...over,
})

const field = (over: Partial<TitleField>): TitleField => ({
  field: 'title_en', column: 'title_en', label: 'English title', type: 'text',
  current: {value: 'X', display: 'X'}, source: 'anilist', sourceLabel: 'AniList', locked: false,
  order: ['anilist', 'myanimelist'], candidates: [cand({})], nextPick: 'anilist', ...over,
})

describe('age', () => {
  const now = new Date('2026-12-13T12:00:00Z')
  it('reads like a person would say it', () => {
    expect(age('2026-12-13T08:00:00Z', now)).toBe('today')
    expect(age('2026-12-12T08:00:00Z', now)).toBe('yesterday')
    expect(age('2026-12-01T12:00:00Z', now)).toBe('12 days ago')
    expect(age('2026-08-01T12:00:00Z', now)).toBe('4 months ago')
    expect(age('2022-01-01T12:00:00Z', now)).toBe('4 years ago')
  })
})

describe('canUse', () => {
  it('needs a value', () => {
    expect(canUse(field({}), cand({value: null}))).toBe(false)
  })
  it('is pointless only for the locked current value', () => {
    expect(canUse(field({}), cand({matchesCurrent: true}))).toBe(true)
    expect(canUse(field({locked: true}), cand({matchesCurrent: true}))).toBe(false)
    expect(canUse(field({locked: true}), cand({source: 'kitsu', matchesCurrent: true}))).toBe(true)
  })
})

describe('notes', () => {
  it('explains why a source does not win', () => {
    expect(candidateNote(field({}), cand({hasRecord: false, value: null}))).toBe('no data stored')
    expect(candidateNote(field({}), cand({listed: false, rank: 0}))).toBe('not in the list: never wins')
    expect(candidateNote(field({type: 'date'}), cand({value: {value: '2010-07', display: '2010-07', partial: true}})))
      .toBe('month only: fills an empty date')
    expect(candidateNote(field({resolution: true, type: 'image'}), cand({value: {value: 'u', display: 'u', width: 460}})))
      .toBe('460px wide')
  })
  it('says what the next merge does', () => {
    expect(nextPickText(field({locked: true}))).toMatch(/^Locked/)
    expect(nextPickText(field({nextPick: ''}))).toMatch(/No source/)
    expect(nextPickText(field({candidates: [cand({matchesCurrent: true})]}))).toBe("The next merge keeps AniList's value.")
    expect(nextPickText(field({source: 'myanimelist'}))).toBe("The next merge would take AniList's value.")
  })
})

describe('httpUrl', () => {
  it('passes http(s) URLs only', () => {
    expect(httpUrl('https://s4.anilist.co/x.jpg')).toBe('https://s4.anilist.co/x.jpg')
    expect(httpUrl(' http://cdn.myanimelist.net/a.jpg ')).toBe('http://cdn.myanimelist.net/a.jpg')
    expect(httpUrl('javascript:alert(1)')).toBeNull()
    expect(httpUrl('JaVaScRiPt:alert(1)')).toBeNull()
    expect(httpUrl('data:image/svg+xml,<svg/>')).toBeNull()
    expect(httpUrl('//evil.example/x.jpg')).toBeNull()
    expect(httpUrl('/relative/x.jpg')).toBeNull()
    expect(httpUrl('not a url')).toBeNull()
    expect(httpUrl('')).toBeNull()
    expect(httpUrl(undefined)).toBeNull()
    expect(httpUrl(42)).toBeNull()
  })
})
