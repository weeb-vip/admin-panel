// The field priority editor's state: a draft source list per field, and
// what saving it would change. Pure, so the rules are tested apart from the
// page.

import {FieldPrecedence, KindPrecedence, SourceDef} from '../../services/api/catalog'

// field -> its draft source order. The image has no entry.
export type Drafts = Record<string, string[]>

export const draftsFrom = (kind: KindPrecedence): Drafts => {
  const out: Drafts = {}
  for (const f of kind.fields) {
    if (f.sources) out[f.field] = [...f.sources]
  }
  return out
}

// list with the source at index from moved to index to.
export function moveSource(list: string[], from: number, to: number): string[] {
  if (from === to || from < 0 || from >= list.length) return list
  const target = Math.max(0, Math.min(list.length - 1, to))
  const out = [...list]
  const [moved] = out.splice(from, 1)
  out.splice(target, 0, moved)
  return out
}

// Adding puts a source last: it only wins when everyone above has nothing.
export const addSource = (list: string[], source: string): string[] =>
  list.includes(source) ? list : [...list, source]

// A list keeps at least one source: with none, nothing could ever win and
// the merger would fall back to the default anyway.
export const removeSource = (list: string[], source: string): string[] =>
  list.length <= 1 ? list : list.filter((s) => s !== source)

export const canRemove = (list: string[]): boolean => list.length > 1

// The sources a field's list leaves out: they never win it.
export const neverWins = (all: SourceDef[], list: string[]): SourceDef[] =>
  all.filter((s) => !list.includes(s.source))

export const sameList = (a: string[] | null | undefined, b: string[] | null | undefined): boolean =>
  (a ?? []).length === (b ?? []).length && (a ?? []).every((s, i) => s === (b ?? [])[i])

export interface FieldChange {
  field: string
  label: string
  before: string[]
  after: string[]
}

// The fields whose draft differs from what is saved, in the page's order.
export function changedFields(kind: KindPrecedence, drafts: Drafts): FieldChange[] {
  const out: FieldChange[] = []
  for (const f of kind.fields) {
    const draft = drafts[f.field]
    if (!f.sources || !draft) continue
    if (!sameList(f.sources, draft)) {
      out.push({field: f.field, label: f.label, before: f.sources, after: draft})
    }
  }
  return out
}

// The save request: only the changed fields.
export const saveBody = (changes: FieldChange[]): Record<string, string[]> =>
  Object.fromEntries(changes.map((c) => [c.field, c.after]))

export const labelOf = (sources: SourceDef[], source: string): string =>
  sources.find((s) => s.source === source)?.label ?? source

// "AniList → MyAnimeList → Kitsu"
export const describeList = (sources: SourceDef[], list: string[]): string =>
  list.map((s) => labelOf(sources, s)).join(' → ')

export const isDraftDefault = (f: FieldPrecedence, draft: string[] | undefined): boolean =>
  sameList(draft, f.defaultSources)
