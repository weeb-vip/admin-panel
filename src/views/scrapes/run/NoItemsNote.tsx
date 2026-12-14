import React from 'react'
import ErrorBanner from '../../../components/ErrorBanner'
import {ScrapeRun} from '../../../services/api/scrapes'

// What the run page says in place of its items when it has none: a run whose
// scraper reports will get them (or never did), one whose scraper does not
// report never will, so it points at the log instead of waiting.
export function noItemsNote(run: Pick<ScrapeRun, 'reportsProgress'>, active: boolean): { message: string, detail?: string } {
  // Undefined: an older API that does not say; read it as reporting.
  if (run.reportsProgress === false) {
    return {message: 'This run doesn’t report per-item progress — follow it in the log below.'}
  }
  return active
    ? {message: 'Waiting for the scraper to report', detail: 'Items appear once the scraper starts its first page.'}
    : {message: 'This run reported no items', detail: 'It ran before progress reporting, or without NATS.'}
}

export default function NoItemsNote({run, active}: { run: Pick<ScrapeRun, 'reportsProgress'>, active: boolean }) {
  const note = noItemsNote(run, active)
  return <ErrorBanner severity="info" message={note.message} detail={note.detail}/>
}
