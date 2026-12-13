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

export const SINCE_CHOICES = [
  {value: '1d', label: '1 day'},
  {value: '7d', label: '7 days'},
  {value: '30d', label: '30 days'},
]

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

// The sources that will run: ticked, and able to do media + scope.
export function liveSources(catalog: SourceCatalog, state: RequestFormState): ScrapeSource[] {
  return catalog.sources.filter((s) => state.picked[s.id] && !whyNot(s, state.media, state.scope))
}

export interface SourceRow {
  source: ScrapeSource
  reason: string
  checked: boolean
  note: string
}

export function sourceRows(catalog: SourceCatalog, state: RequestFormState): SourceRow[] {
  return catalog.sources.map((source) => {
    const reason = whyNot(source, state.media, state.scope)
    const checked = !reason && !!state.picked[source.id]
    const note = reason
      || source.media.find((m) => m.media === state.media)?.scopes?.find((s) => s.scope === state.scope)?.note
      || ''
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

// A choice list with its required choices in, narrowed to the media.
function normalChoices(opt: SourceOption, media: Media, v: unknown): string[] {
  const allowed = choicesFor(opt, media)
  const picked = Array.isArray(v) ? v : (opt.default as string[])
  const out = allowed.filter((c) => c.required || picked.includes(c.value)).map((c) => c.value)
  return out
}

// The value the form shows and sends for a (visible, merged) option.
export function optionValue(state: RequestFormState, opt: SourceOption): OptionValue {
  const v = state.values[opt.id]
  switch (opt.type) {
    case 'int':
      return clampInt(v === undefined ? opt.default : v, opt)
    case 'choices':
      return normalChoices(opt, state.media, v)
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
  if (fields.includes('since')) scope.since = state.since
  const shownOptions = visibleOptions(catalog, state)
  const req: ScrapeRequest = {
    media: state.media,
    scope,
    sources: liveSources(catalog, state).map((src) => {
      const options: Record<string, OptionValue> = {}
      for (const opt of src.options) {
        // The shown (merged) option's value, the same for every source.
        const shown = shownOptions.find((o) => o.option.id === opt.id)
        if (shown && applies(opt, state.media, state.scope)) options[opt.id] = optionValue(state, shown.option)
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
