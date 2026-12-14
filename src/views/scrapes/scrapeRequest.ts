import {
  Media,
  OptionValue,
  ScrapeRequest,
  ScrapeSource,
  SourceCatalog,
  SourceOption,
  TitleScope,
} from '../../services/api/scrapes'

// The "Start a scrape" form's rules. Everything here reads the source
// registry (GET /api/scrapes/sources); nothing names a source, so a new
// source in scraper-api's registry shows up with no change here.

export interface RequestFormState {
  media: Media
  scope: TitleScope
  season: string
  year: number
  since: string
  titles: string
  // Sources the user ticked; one that cannot do media + scope stays ticked
  // but is left out until it can.
  picked: Record<string, boolean>
  // Option values by option id, shared by every source that takes it.
  values: Record<string, OptionValue>
}

// Recently updated's window: "7d", or "all" (every new title) where a
// source's registry entry allows it.
export const SINCE_ALL = 'all'

export const daysLabel = (n: number) => n === 1 ? '1 day' : `${n} days`

// The window's days, or null for all new (or something unreadable).
export function sinceDays(since: string): number | null {
  const m = /^(\d+)d$/.exec(since.trim())
  return m ? Number(m[1]) : null
}

// Whether any source can take all new for media + Recently updated.
export function allNewOffered(catalog: SourceCatalog, media: Media): boolean {
  return catalog.sources.some((s) => scopeSupport(s, media, 'updated')?.allNew)
}

// The window as sent: all new, or whole days clamped into the registry's range.
export function sinceValue(catalog: SourceCatalog, since: string): string {
  if (since === SINCE_ALL) return SINCE_ALL
  const {minDays, maxDays} = catalog.since
  return `${clampInt(sinceDays(since), {min: minDays, max: maxDays, default: 7})}d`
}

// The season that starts next, which is the one usually being filled in.
export function upcomingSeason(seasons: string[], now = new Date()): { season: string, year: number } {
  const index = Math.floor(now.getMonth() / 3)
  return index === 3
    ? {season: seasons[0], year: now.getFullYear() + 1}
    : {season: seasons[index + 1], year: now.getFullYear()}
}

export function initialState(catalog: SourceCatalog, now = new Date()): RequestFormState {
  const {season, year} = upcomingSeason(catalog.seasons, now)
  const state: RequestFormState = {
    media: catalog.media[0].id,
    scope: catalog.scopes[0].id,
    season,
    year,
    since: '7d',
    titles: '',
    picked: {},
    values: {},
  }
  // Start with the sources that can do the first choice, as the prototype.
  for (const src of catalog.sources) {
    if (!whyNot(src, state.media, state.scope)) state.picked[src.id] = true
  }
  return seedValues(catalog, state)
}

export const seasonLabel = (s: string) => s[0] + s.slice(1).toLowerCase()

function scopeSupport(src: ScrapeSource, media: Media, scope: TitleScope) {
  return src.media.find((m) => m.media === media && m.supported)?.scopes?.find((s) => s.scope === scope)
}

// Why src cannot scrape media + scope, or '' when it can.
export function whyNot(src: ScrapeSource, media: Media, scope: TitleScope): string {
  const m = src.media.find((x) => x.media === media)
  if (!m || !m.supported) return m?.reason || `${src.label} has no ${media}`
  const s = m.scopes?.find((x) => x.scope === scope)
  if (!s) return `${src.label} cannot do this`
  return s.supported ? '' : (s.reason || `${src.label} cannot do this`)
}

// A scope is off for a media when no source can do it; its reason is the
// first one given by a source that has that media at all.
export function scopeOff(catalog: SourceCatalog, media: Media, scope: TitleScope): string {
  if (catalog.sources.some((s) => !whyNot(s, media, scope))) return ''
  const withMedia = catalog.sources.find((s) => s.media.some((m) => m.media === media && m.supported))
  return withMedia ? whyNot(withMedia, media, scope) : `Nothing scrapes ${media}`
}

// Picking a media moves the scope off one it cannot have (a season for
// manga goes to the titles we have).
export function pickMedia(catalog: SourceCatalog, state: RequestFormState, media: Media): RequestFormState {
  let scope = state.scope
  if (scopeOff(catalog, media, scope)) {
    const fallback = catalog.scopes.find((s) => s.id === 'catalog' && !scopeOff(catalog, media, s.id))
      || catalog.scopes.find((s) => !scopeOff(catalog, media, s.id))
    scope = fallback ? fallback.id : scope
  }
  return {...state, media, scope}
}

export function scopeFields(catalog: SourceCatalog, scope: TitleScope) {
  return catalog.scopes.find((s) => s.id === scope)?.fields || []
}

// Why src cannot run this request: whyNot, or a window it cannot take.
export function blockedBy(src: ScrapeSource, state: RequestFormState): string {
  const reason = whyNot(src, state.media, state.scope)
  if (reason) return reason
  if (state.scope === 'updated' && state.since === SINCE_ALL && !scopeSupport(src, state.media, 'updated')?.allNew) {
    return 'Needs a window of days, not all new'
  }
  return ''
}

// The sources that will run: ticked, and able to do this request.
export function liveSources(catalog: SourceCatalog, state: RequestFormState): ScrapeSource[] {
  return catalog.sources.filter((s) => state.picked[s.id] && !blockedBy(s, state))
}

export interface SourceRow {
  source: ScrapeSource
  reason: string
  checked: boolean
  note: string
}

export function sourceRows(catalog: SourceCatalog, state: RequestFormState): SourceRow[] {
  return catalog.sources.map((source) => {
    const reason = blockedBy(source, state)
    const checked = !reason && !!state.picked[source.id]
    const note = reason || scopeSupport(source, state.media, state.scope)?.note || ''
    return {source, reason, checked, note}
  })
}

function applies(opt: SourceOption, media: Media, scope: TitleScope) {
  return (!opt.media?.length || opt.media.includes(media)) && (!opt.scopes?.length || opt.scopes.includes(scope))
}

export function choicesFor(opt: SourceOption, media: Media) {
  return (opt.choices || []).filter((c) => !c.media?.length || c.media.includes(media))
}

export interface VisibleOption {
  // The option as the form shows it: for an id several sources share, the
  // first one's, with the tightest min and max of them all and its default
  // clamped into them.
  option: SourceOption
  // The live sources that take it, in registry order.
  sources: ScrapeSource[]
}

// One control per option id the live sources take here, labelled with
// those sources.
export function visibleOptions(catalog: SourceCatalog, state: RequestFormState): VisibleOption[] {
  const out: VisibleOption[] = []
  for (const src of liveSources(catalog, state)) {
    for (const opt of src.options) {
      if (!applies(opt, state.media, state.scope)) continue
      const seen = out.find((o) => o.option.id === opt.id)
      if (!seen) {
        out.push({option: {...opt}, sources: [src]})
        continue
      }
      seen.sources.push(src)
      const o = seen.option
      if (opt.min !== undefined) o.min = o.min === undefined ? opt.min : Math.max(o.min, opt.min)
      if (opt.max !== undefined) o.max = o.max === undefined ? opt.max : Math.min(o.max, opt.max)
    }
  }
  for (const {option} of out) {
    if (option.type === 'int') option.default = clampInt(option.default as number, option)
  }
  return out
}

// A number into the option's range; anything that is not a number is its
// default (or its minimum).
export function clampInt(v: unknown, opt: Pick<SourceOption, 'min' | 'max' | 'default'>): number {
  let n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN
  if (!Number.isFinite(n)) {
    n = typeof opt.default === 'number' && Number.isFinite(opt.default) ? opt.default : (opt.min ?? 0)
  }
  n = Math.trunc(n)
  if (opt.min !== undefined) n = Math.max(opt.min, n)
  if (opt.max !== undefined) n = Math.min(opt.max, n)
  return n
}

export const clampYear = (catalog: SourceCatalog, year: unknown) =>
  clampInt(year, {min: catalog.years.min, max: catalog.years.max, default: new Date().getFullYear()})

// A choice list as stored: its required choices in, in registry order,
// and not narrowed to the media (a choice the other media has survives a
// switch and back).
function normalChoices(opt: SourceOption, v: unknown): string[] {
  const picked = Array.isArray(v) ? v : Array.isArray(opt.default) ? opt.default : []
  return (opt.choices || []).filter((c) => c.required || picked.includes(c.value)).map((c) => c.value)
}

// A choice list as sent: narrowed to the media, and undefined when it is
// every choice the media has (the source's default, so nothing to send).
export function sentChoices(opt: SourceOption, media: Media, v: string[]): string[] | undefined {
  const allowed = choicesFor(opt, media).map((c) => c.value)
  const out = allowed.filter((c) => v.includes(c))
  return out.length === allowed.length ? undefined : out
}

// The value the form shows and sends for a (visible, merged) option.
export function optionValue(state: RequestFormState, opt: SourceOption): OptionValue {
  const v = state.values[opt.id]
  switch (opt.type) {
    case 'int':
      return clampInt(v === undefined ? opt.default : v, opt)
    case 'choices':
      return normalChoices(opt, v)
    default:
      return v === undefined ? opt.default : v
  }
}

// Stores the shown value of every visible option that has none yet, so the
// value on screen is the one every source is sent.
export function seedValues(catalog: SourceCatalog, state: RequestFormState): RequestFormState {
  let values = state.values
  for (const {option} of visibleOptions(catalog, state)) {
    if (values[option.id] === undefined) {
      values = {...values, [option.id]: optionValue(state, option)}
    }
  }
  return values === state.values ? state : {...state, values}
}

// A dry run that some live source cannot honour: those sources would write
// for real. Read from the registry by the option id "dryRun".
export function dryRunWarning(catalog: SourceCatalog, state: RequestFormState): string {
  const dry = visibleOptions(catalog, state).find((o) => o.option.id === 'dryRun')
  if (!dry || optionValue(state, dry.option) !== true) return ''
  const without = liveSources(catalog, state).filter((s) => !dry.sources.includes(s))
  if (without.length === 0) return ''
  const names = without.map((s) => s.label).join(' and ')
  return `${names} ${without.length === 1 ? 'has' : 'have'} no dry run: ${without.length === 1 ? 'its run' : 'their runs'} would write for real.`
}

// Splits pasted titles on whitespace and commas.
export const splitTitles = (text: string) => text.split(/[\s,]+/).filter(Boolean)

export function buildScrapeRequest(catalog: SourceCatalog, state: RequestFormState, force = false): ScrapeRequest {
  const fields = scopeFields(catalog, state.scope)
  const scope: ScrapeRequest['scope'] = {type: state.scope}
  if (fields.includes('season')) scope.season = state.season
  if (fields.includes('year')) scope.year = clampYear(catalog, state.year)
  if (fields.includes('titles')) scope.titles = splitTitles(state.titles)
  if (fields.includes('since')) scope.since = sinceValue(catalog, state.since)
  const shownOptions = visibleOptions(catalog, state)
  const req: ScrapeRequest = {
    media: state.media,
    scope,
    sources: liveSources(catalog, state).map((src) => {
      const options: Record<string, OptionValue> = {}
      for (const opt of src.options) {
        // The shown (merged) option's value, the same for every source.
        const shown = shownOptions.find((o) => o.option.id === opt.id)
        if (!shown || !applies(opt, state.media, state.scope)) continue
        const value = optionValue(state, shown.option)
        if (opt.type === 'choices') {
          const sent = sentChoices(opt, state.media, value as string[])
          if (sent) options[opt.id] = sent
        } else {
          options[opt.id] = value
        }
      }
      return Object.keys(options).length ? {id: src.id, options} : {id: src.id}
    }),
  }
  if (force) req.force = true
  return req
}

export function startLabel(n: number) {
  return n === 0 ? 'Start' : n === 1 ? 'Start 1 run' : `Start ${n} runs`
}

// The pasted-title formats the live sources take, for the titles hint.
export function titleFormats(catalog: SourceCatalog, state: RequestFormState): string {
  return liveSources(catalog, state).map((s) => s.titleFormats).filter(Boolean).join(' · ')
}
