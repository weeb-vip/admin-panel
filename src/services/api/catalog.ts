// Client for scraper-api's catalog merge controls (/api/scrapes/catalog):
// the source order per merged field, and per title where each field came
// from. Served on this origin through the admin panel's oauth2-proxy, like
// /api/scrapes (and by the Vite dev proxy locally).

import {ScrapeApiError} from './scrapes'

const BASE = '/api/scrapes/catalog'

// field_precedence / field_provenance name manga "work".
export type MediaKind = 'anime' | 'work'

export interface SourceDef {
  source: string
  label: string
}

export interface FieldDef {
  // The merge field's name (field_precedence.field).
  field: string
  // The column it lands in (field_provenance.field).
  column: string
  label: string
  type: 'text' | 'longtext' | 'date' | 'number' | 'image' | 'work'
  // The image: no list, the highest resolution wins.
  resolution?: boolean
}

export interface FieldPrecedence extends FieldDef {
  // Null for the image.
  sources: string[] | null
  defaultSources: string[] | null
  isDefault: boolean
  updatedAt?: string
  updatedBy?: string
  // Stored sources the merger ignores (unknown or repeated).
  ignored?: string[]
}

export interface KindPrecedence {
  kind: MediaKind
  label: string
  sources: SourceDef[]
  fields: FieldPrecedence[]
}

export interface PrecedenceView {
  staleAfterDays: number
  kinds: KindPrecedence[]
}

export interface FieldValue {
  // A string, a number, or a date "2009-04-05" ("2009-04" for a month).
  value: string | number
  display: string
  partial?: boolean
  width?: number
}

export interface TitleSource {
  source: string
  label: string
  sourceId: string
  url?: string
  fetchedAt: string
  stale: boolean
  unreadable?: boolean
}

export interface Candidate {
  source: string
  label: string
  // 1-based place in the order that applies; 0 = not in the list.
  rank: number
  listed: boolean
  stale: boolean
  hasRecord: boolean
  value: FieldValue | null
  matchesCurrent: boolean
}

export interface TitleField extends FieldDef {
  current: FieldValue | null
  source: string
  sourceLabel: string
  // No provenance row: the merger takes the value to be MAL's.
  sourceAssumed?: boolean
  locked: boolean
  lockedBy?: string
  updatedAt?: string
  // The list for this title, stale sources moved to the end; null for the image.
  order: string[] | null
  candidates: Candidate[]
  // What the next merge would take the field from ('' when locked or none).
  nextPick: string
}

export interface TitleView {
  kind: MediaKind
  id: string
  title: string
  malId?: number
  type?: string
  staleAfterDays: number
  sources: TitleSource[]
  fields: TitleField[]
}

export interface TitleRef {
  id: string
  malId?: number
  type?: string
  titleEn?: string
  titleRomaji?: string
  titleNative?: string
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(BASE + path, {
    credentials: 'same-origin',
    headers: {'Content-Type': 'application/json'},
    ...init,
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new ScrapeApiError(body.error || `${res.status} ${res.statusText}`, res.status)
  }
  return body as T
}

const enc = encodeURIComponent

export const getPrecedence = (): Promise<PrecedenceView> => call('/precedence')

// precedence is every list read back after the save; null when the save
// committed but that read failed (refetch instead).
export interface SaveResult {
  precedence: PrecedenceView | null
  changed: string[]
  saved: Record<string, string[]>
}

export const savePrecedence = (kind: MediaKind, fields: Record<string, string[]>): Promise<SaveResult> => call(`/precedence/${kind}`, {method: 'PUT', body: JSON.stringify({fields})})

export const resetPrecedence = (kind: MediaKind, field: string): Promise<PrecedenceView> =>
  call(`/precedence/${kind}/${enc(field)}/reset`, {method: 'POST'})

export const searchTitles = async (kind: MediaKind, q: string): Promise<TitleRef[]> =>
  (await call<{ titles: TitleRef[] }>(`/titles?kind=${kind}&q=${enc(q)}`)).titles

export const getTitleFields = (kind: MediaKind, id: string): Promise<TitleView> =>
  call(`/titles/${kind}/${enc(id)}`)

export const setFieldLock = (kind: MediaKind, id: string, field: string, locked: boolean): Promise<TitleView> =>
  call(`/titles/${kind}/${enc(id)}/fields/${enc(field)}/lock`, {method: 'POST', body: JSON.stringify({locked})})

export const applySourceValue = (kind: MediaKind, id: string, field: string, source: string): Promise<TitleView> =>
  call(`/titles/${kind}/${enc(id)}/fields/${enc(field)}/use`, {method: 'POST', body: JSON.stringify({source})})

// Where a title's detail page is.
export const titlePath = (kind: MediaKind, id: string): string =>
  kind === 'anime' ? `/show/${enc(id)}?tab=fields` : `/manga/${enc(id)}`

export const titleName = (t: TitleRef): string =>
  t.titleEn || t.titleRomaji || t.titleNative || t.id
