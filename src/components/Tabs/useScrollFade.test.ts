import {describe, expect, it} from 'vitest'
import {fadeFor} from './useScrollFade'

describe('fadeFor', () => {
  it('fades the edges with more to scroll', () => {
    expect(fadeFor(0, 400, 400)).toBe('')
    expect(fadeFor(0, 500, 390)).toBe('right')
    expect(fadeFor(50, 500, 390)).toBe('both')
    expect(fadeFor(110, 500, 390)).toBe('left')
  })
})
