import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {describe, expect, it} from 'vitest'
import NoItemsNote, {noItemsNote} from './NoItemsNote'

const render = (reportsProgress: boolean | undefined, active: boolean) =>
  renderToStaticMarkup(React.createElement(NoItemsNote, {run: {reportsProgress}, active}))

describe('the note in place of a run\'s items', () => {
  it('points a run that does not report at its log, running or not', () => {
    for (const active of [true, false]) {
      const html = render(false, active)
      expect(html).toContain('This run doesn’t report per-item progress — follow it in the log below.')
      expect(html).not.toContain('Waiting for the scraper')
      expect(html).not.toContain('first page')
    }
  })

  it('keeps waiting for a running run that reports', () => {
    const html = render(true, true)
    expect(html).toContain('Waiting for the scraper to report')
    expect(html).toContain('Items appear once the scraper starts its first page.')
    expect(html).not.toContain('per-item progress')
  })

  it('says a finished reporting run reported nothing', () => {
    expect(noItemsNote({reportsProgress: true}, false).message).toBe('This run reported no items')
  })

  it('reads an API that does not say as reporting', () => {
    expect(noItemsNote({}, true).message).toBe('Waiting for the scraper to report')
  })
})
