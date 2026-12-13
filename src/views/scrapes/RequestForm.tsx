import React from 'react'
import Chip from '../../components/Chip'
import {OptionValue, SourceCatalog} from '../../services/api/scrapes'
import {
  choicesFor,
  dryRunWarning,
  liveSources,
  optionValue,
  pickMedia,
  RequestFormState,
  scopeFields,
  scopeOff,
  seasonLabel,
  SINCE_CHOICES,
  sourceRows,
  titleFormats,
  visibleOptions,
} from './scrapeRequest'

// The "Start a scrape" form: what, which titles, from where, then the
// options the ticked sources take. It is drawn entirely from the source
// registry; there is no per-source code here.

interface Props {
  catalog: SourceCatalog
  state: RequestFormState
  onChange: (state: RequestFormState) => void
  // The Start row (button, banners), which the container owns.
  footer: React.ReactNode
}

const sectionClass = 'px-5 py-5 border-b border-weeb-border space-y-3'
const headingClass = 'm-0 text-xs font-semibold uppercase tracking-wider text-weeb-fg-secondary'

function Heading({children}: { children: React.ReactNode }) {
  return <h3 className={headingClass}>{children}</h3>
}

// "· MyAnimeList, AniList": which sources an option goes to.
function For({names}: { names: string[] }) {
  return <span className="text-weeb-fg-muted font-normal"> · {names.join(', ')}</span>
}

export default function RequestForm({catalog, state, onChange, footer}: Props) {
  const set = (patch: Partial<RequestFormState>) => onChange({...state, ...patch})
  const setValue = (id: string, v: OptionValue) => onChange({...state, values: {...state.values, [id]: v}})
  const fields = scopeFields(catalog, state.scope)
  const scopeDef = catalog.scopes.find((s) => s.id === state.scope)
  const rows = sourceRows(catalog, state)
  const options = visibleOptions(catalog, state)
  const warning = dryRunWarning(catalog, state)
  const live = liveSources(catalog, state)
  const formats = titleFormats(catalog, state)

  return (
    <div>
      <section className={sectionClass} aria-labelledby="req-what">
        <Heading><span id="req-what">1 · What</span></Heading>
        <div className="seg" role="radiogroup" aria-labelledby="req-what">
          {catalog.media.map((m) => (
            <Chip key={m.id} role="radio" ariaSelected={state.media === m.id} selected={state.media === m.id}
                  onClick={() => onChange(pickMedia(catalog, state, m.id))}>
              {m.label}
            </Chip>
          ))}
        </div>
      </section>

      <section className={sectionClass} aria-labelledby="req-which">
        <Heading><span id="req-which">2 · Which titles</span></Heading>
        <div className="seg" role="radiogroup" aria-labelledby="req-which">
          {catalog.scopes.map((s) => {
            const off = scopeOff(catalog, state.media, s.id)
            return (
              <Chip key={s.id} role="radio" ariaSelected={state.scope === s.id} selected={state.scope === s.id}
                    disabled={!!off} title={off || undefined} onClick={() => set({scope: s.id})}>
                {s.label}
              </Chip>
            )
          })}
        </div>
        {scopeDef?.help && <p className="m-0 text-sm text-weeb-fg-secondary">{scopeDef.help}</p>}

        {(fields.includes('season') || fields.includes('year')) && (
          <div className="flex flex-wrap gap-3">
            {fields.includes('season') && (
              <div>
                <label className="field-label" htmlFor="req-season">Season</label>
                <select id="req-season" className="field w-40" value={state.season}
                        onChange={(e) => set({season: e.target.value})}>
                  {catalog.seasons.map((s) => <option key={s} value={s}>{seasonLabel(s)}</option>)}
                </select>
              </div>
            )}
            {fields.includes('year') && (
              <div>
                <label className="field-label" htmlFor="req-year">Year</label>
                <input id="req-year" type="number" className="field w-28" value={state.year}
                       onChange={(e) => set({year: parseInt(e.target.value, 10) || 0})}/>
              </div>
            )}
          </div>
        )}
        {fields.includes('titles') && (
          <div>
            <label className="field-label" htmlFor="req-titles">
              Links or ids, one per line — from any source; each goes to the source it belongs to
            </label>
            <textarea id="req-titles" rows={3} className="field num" value={state.titles}
                      placeholder={'https://myanimelist.net/anime/5114\nhttps://anilist.co/anime/21'}
                      onChange={(e) => set({titles: e.target.value})}/>
            {formats && <p className="field-hint">Takes {formats}.</p>}
          </div>
        )}
        {fields.includes('since') && (
          <div>
            <label className="field-label" htmlFor="req-since">Changed in the last</label>
            <select id="req-since" className="field w-40" value={state.since} onChange={(e) => set({since: e.target.value})}>
              {SINCE_CHOICES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
          </div>
        )}
      </section>

      <section className={sectionClass} aria-labelledby="req-from">
        <Heading><span id="req-from">3 · From</span></Heading>
        <div className="space-y-2">
          {rows.map((row) => (
            <label key={row.source.id}
                   className={`source-row${row.checked ? ' is-on' : ''}${row.reason ? ' is-off' : ''}`}>
              <input type="checkbox"
                     checked={row.checked} disabled={!!row.reason}
                     onChange={() => set({picked: {...state.picked, [row.source.id]: !state.picked[row.source.id]}})}/>
              <span className="flex flex-col gap-0.5 min-w-0">
                <span className="font-medium text-weeb-fg">{row.source.label}</span>
                <span className="text-[13px] text-weeb-fg-muted">{row.note}</span>
              </span>
            </label>
          ))}
        </div>
      </section>

      <section className={sectionClass} aria-labelledby="req-options">
        <Heading><span id="req-options">Options</span></Heading>
        {live.length === 0 && <p className="m-0 text-sm text-weeb-fg-muted">Pick a source to see its options.</p>}
        {live.length > 0 && options.length === 0 && <p className="m-0 text-sm text-weeb-fg-muted">The sources you picked take no options here.</p>}
        <div className="space-y-4">
          {options.map(({option, sources}) => {
            const names = sources.map((s) => s.label)
            const value = optionValue(state, option)
            const id = `req-opt-${option.id}`
            switch (option.type) {
              case 'bool':
                return (
                  <div key={option.id}>
                    <label className="check min-h-[36px]">
                      <input id={id} type="checkbox" checked={value === true} onChange={(e) => setValue(option.id, e.target.checked)}/>
                      <span>{option.label}<For names={names}/></span>
                    </label>
                    {option.id === 'dryRun' && warning && (
                      <p className="m-0 mt-1 text-[13px] text-weeb-amber">{warning}</p>
                    )}
                  </div>
                )
              case 'int':
                return (
                  <div key={option.id}>
                    <label className="field-label" htmlFor={id}>{option.label}<For names={names}/></label>
                    <input id={id} type="number" className="field w-28" min={option.min} max={option.max}
                           value={typeof value === 'number' ? value : 0}
                           onChange={(e) => setValue(option.id, parseInt(e.target.value, 10) || 0)}/>
                  </div>
                )
              case 'choices': {
                const picked = Array.isArray(value) ? value : []
                return (
                  <fieldset key={option.id}>
                    <legend className="field-label">{option.label}<For names={names}/></legend>
                    <div className="flex flex-wrap gap-x-5 gap-y-2">
                      {choicesFor(option, state.media).map((c) => (
                        <label key={c.value} className="check min-h-[36px]">
                          <input type="checkbox" checked={picked.includes(c.value)}
                                 onChange={(e) => setValue(option.id, e.target.checked
                                   ? [...picked, c.value]
                                   : picked.filter((x) => x !== c.value))}/>
                          {c.label}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                )
              }
            }
            return null
          })}
        </div>
      </section>

      <div className="px-5 py-5">{footer}</div>
    </div>
  )
}
