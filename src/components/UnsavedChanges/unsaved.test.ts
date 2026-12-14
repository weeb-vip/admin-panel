import {afterEach, describe, expect, it} from 'vitest'
import {confirmLeave, setUnsaved, unsavedMessage} from './unsaved'

describe('unsaved changes', () => {
  afterEach(() => {
    setUnsaved('a', null)
    setUnsaved('b', null)
  })

  it('lets you leave with nothing unsaved, without asking', () => {
    let asked = 0
    expect(confirmLeave(() => { asked++; return false })).toBe(true)
    expect(asked).toBe(0)
  })

  it('asks with the page\'s message and follows the answer', () => {
    setUnsaved('a', 'You have 2 unsaved changes.')
    const asked: string[] = []
    expect(confirmLeave((m) => { asked.push(m); return false })).toBe(false)
    expect(confirmLeave((m) => { asked.push(m); return true })).toBe(true)
    expect(asked).toEqual(['You have 2 unsaved changes.', 'You have 2 unsaved changes.'])
  })

  it('clears per page', () => {
    setUnsaved('a', 'A')
    setUnsaved('b', 'B')
    setUnsaved('a', null)
    expect(unsavedMessage()).toBe('B')
    setUnsaved('b', null)
    expect(unsavedMessage()).toBeNull()
  })
})
