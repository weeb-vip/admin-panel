import {describe, expect, it} from 'vitest'
import {nextActiveTab} from './Tabs'

describe('nextActiveTab', () => {
  const tabs = ['Episodes', 'Fields & sources', 'Artworks']
  it('follows a changed default (the ?tab param)', () => {
    expect(nextActiveTab(tabs, 'Episodes', 'Episodes', 'Fields & sources')).toBe('Fields & sources')
  })
  it('keeps the tab the user picked while the default stays', () => {
    expect(nextActiveTab(tabs, 'Artworks', 'Episodes', 'Episodes')).toBe('Artworks')
  })
  it('falls back to the default when the open tab is gone', () => {
    expect(nextActiveTab(['Episodes'], 'Artworks', 'Episodes', 'Episodes')).toBe('Episodes')
  })
})
