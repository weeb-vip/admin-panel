// The field priority editor's state: a draft source list per field, and
// what saving it would change. Pure, so the rules are tested apart from the
// page.

import {FieldPrecedence, KindPrecedence, MediaKind, PrecedenceView, SaveResult, SourceDef} from '../../services/api/catalog'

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

// A save: the fields set to a custom order (one PUT), and the fields edited
// back to their default, which are reset instead (so the server stores
// "the default", not a copy of today's default list).
export interface SavePlan {
  put: Record<string, string[]> | null
  resets: string[]
}

export function planSave(kind: KindPrecedence, changes: FieldChange[]): SavePlan {
  const put: Record<string, string[]> = {}
  const resets: string[] = []
  for (const c of changes) {
    const f = kind.fields.find((x) => x.field === c.field)
    if (f && isDraftDefault(f, c.after)) resets.push(c.field)
    else put[c.field] = c.after
  }
  return {put: Object.keys(put).length > 0 ? put : null, resets}
}

export interface SaveApi {
  put: (kind: MediaKind, fields: Record<string, string[]>) => Promise<SaveResult>
  reset: (kind: MediaKind, field: string) => Promise<PrecedenceView>
}

// Runs a SavePlan: the PUT, then each reset. view is the last lists the
// server sent back (null when it could not read them: refetch).
export async function runSave(kind: KindPrecedence, changes: FieldChange[], api: SaveApi):
  Promise<{ view: PrecedenceView | null, changed: number }> {
  const plan = planSave(kind, changes)
  let view: PrecedenceView | null = null
  let changed = 0
  if (plan.put) {
    const res = await api.put(kind.kind, plan.put)
    view = res.precedence
    changed += res.changed.length
  }
  for (const field of plan.resets) {
    view = await api.reset(kind.kind, field)
    changed++
  }
  return {view, changed}
}
