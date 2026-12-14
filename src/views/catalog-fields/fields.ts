// What the "Fields & sources" section says about a field. Pure, for tests.

import {Candidate, TitleField} from '../../services/api/catalog'

// "today", "3 days ago", "4 months ago".
export function age(iso: string, now: Date = new Date()): string {
  const days = Math.floor((now.getTime() - new Date(iso).getTime()) / 86_400_000)
  if (days < 1) return 'today'
  if (days === 1) return 'yesterday'
  if (days < 60) return `${days} days ago`
  const months = Math.floor(days / 30)
  if (months < 24) return `${months} months ago`
  return `${Math.floor(days / 365)} years ago`
}

// "Use this" sets the field to the candidate's value and locks it. Nothing
// to use without a value; and pointless when the field already shows that
// value from that source, locked.
export function canUse(f: TitleField, c: Candidate): boolean {
  if (!c.value) return false
  return !(f.locked && f.source === c.source && c.matchesCurrent)
}

// Why a candidate does not win, or that it is the one in use.
export function candidateNote(f: TitleField, c: Candidate): string {
  if (!c.hasRecord) return 'no data stored'
  if (!c.value) return 'has no value'
  if (f.resolution) return c.value.width ? `${c.value.width}px wide` : 'width unknown'
  if (!c.listed) return 'not in the list: never wins'
  if (c.value.partial && f.type === 'date') return 'month only: fills an empty date'
  return ''
}

// The sentence under the candidates: who the next merge takes the field from.
export function nextPickText(f: TitleField): string {
  if (f.locked) return 'Locked: merges leave this field as it is.'
  if (!f.nextPick) return 'No source has a value the next merge could use; the field stays as it is.'
  const c = f.candidates.find((x) => x.source === f.nextPick)
  const label = c?.label ?? f.nextPick
  if (f.nextPick === f.source && (!c?.value || c.matchesCurrent)) return `The next merge keeps ${label}'s value.`
  return `The next merge would take ${label}'s value.`
}

// Short display of a value for the table: long text is clamped by CSS, so
// this only trims whitespace.
export const shortValue = (f: TitleField): string => (f.current?.display ?? '').trim()

// v as an absolute http(s) URL, or null: values and record URLs come from
// scraped data, so anything else (javascript:, data:, relative) is shown as
// text, never linked or loaded.
export function httpUrl(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const s = v.trim()
  if (!/^https?:\/\//i.test(s)) return null
  try {
    const u = new URL(s)
    return u.protocol === 'http:' || u.protocol === 'https:' ? s : null
  } catch {
    return null
  }
}
