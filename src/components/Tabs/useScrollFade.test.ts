import {describe, expect, it} from 'vitest'
import {fadeFor, revealScrollLeft} from './useScrollFade'

describe('fadeFor', () => {
  it('fades the edges with more to scroll', () => {
    expect(fadeFor(0, 400, 400)).toBe('')
    expect(fadeFor(0, 500, 390)).toBe('right')
    expect(fadeFor(50, 500, 390)).toBe('both')
    expect(fadeFor(110, 500, 390)).toBe('left')
  })
})

describe('revealScrollLeft', () => {
  // A row 390 wide; tabs given by their start and end in the row's content.
  it('leaves the row alone when the tab is in view', () => {
    expect(revealScrollLeft(0, 390, 10, 120)).toBe(0)
    expect(revealScrollLeft(100, 390, 150, 480)).toBe(100)
  })
  it('scrolls just far enough to show a tab past either edge', () => {
    expect(revealScrollLeft(0, 390, 400, 500)).toBe(110)
    expect(revealScrollLeft(200, 390, 50, 150)).toBe(50)
  })
  it('shows the start of a tab wider than the row', () => {
    expect(revealScrollLeft(0, 100, 150, 400)).toBe(150)
  })
})
