import React, {useEffect, useState} from 'react'
import {useQuery} from '@tanstack/react-query'
import {Combobox, ComboboxButton, ComboboxInput, ComboboxOption, ComboboxOptions} from '@headlessui/react'
import {format} from 'date-fns'
import Chip from '../../components/Chip'
import {errorCode, retryUnlessDenied} from '../../services/api/admin'
import {CATEGORIES, FormErrors, listTags, TagForm, TaxonomyTag} from '../../services/api/tags'

export function useDebounced<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(t)
  }, [value, delay])
  return debounced
}

export function formatDay(at: string | null | undefined, long = false): string {
  if (!at) return '—'
  const d = new Date(at)
  if (isNaN(d.getTime())) return '—'
  return format(d, long ? 'd MMM yyyy, HH:mm' : 'd MMM yyyy')
}

export function CategoryChip({category}: { category: string }) {
  return <Chip size="sm" mono>{category}</Chip>
}

export function AdultChip() {
  return <Chip size="sm" tone="red">18+</Chip>
}

// The words for an error from a tag mutation.
export function errorText(err: unknown): string {
  switch (errorCode(err)) {
    case 'UNAUTHORIZED':
      return 'Your session has expired. Sign in again and retry.'
    case 'FORBIDDEN':
      return 'Your account no longer has the admin role, so this was refused.'
    default:
      return `That didn't work: ${err instanceof Error ? err.message : String(err)}`
  }
}

interface TagPickerProps {
  id: string
  value: string | null
  onChange: (slug: string | null) => void
  // Tags that may not be picked (the tag itself, as its own parent).
  exclude?: string[]
  placeholder?: string
  autoFocus?: boolean
  invalid?: boolean
  describedBy?: string
}

// A searchable combobox of existing tags. The value is a slug.
export function TagPicker({id, value, onChange, exclude = [], placeholder = 'Search tags…', autoFocus, invalid, describedBy}: TagPickerProps) {
  const [query, setQuery] = useState('')
  const search = useDebounced(query.trim(), 200)
  const tags = useQuery({
    queryKey: ['taxonomy-tags', 'picker', search],
    queryFn: () => listTags(search, '', 1, 20),
    keepPreviousData: true,
    retry: retryUnlessDenied,
  })
  const [picked, setPicked] = useState<TaxonomyTag | null>(null)
  const options = (tags.data?.items ?? []).filter((t) => !exclude.includes(t.slug))

  // The picked tag's name for the input; a slug given from outside shows as is.
  const display = (slug: string | null) => {
    if (!slug) return ''
    const t = picked?.slug === slug ? picked : tags.data?.items.find((i) => i.slug === slug)
    return t ? t.name : slug
  }

  return (
    <Combobox value={value} onChange={(slug: string | null) => {
      setPicked(tags.data?.items.find((t) => t.slug === slug) ?? null)
      onChange(slug)
    }} onClose={() => setQuery('')}>
      <div className="relative">
        <ComboboxInput id={id} className="field pr-9" autoFocus={autoFocus}
                       aria-invalid={invalid || undefined} aria-describedby={describedBy}
                       placeholder={placeholder} autoComplete="off"
                       displayValue={display} onChange={(e) => setQuery(e.target.value)}/>
        <ComboboxButton className="absolute inset-y-0 right-0 px-3 text-weeb-fg-muted" aria-label="Show tags">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
               aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
        </ComboboxButton>
      </div>
      <ComboboxOptions anchor="bottom start" className="combo-options combo-options--over-modal weeb-floating [--anchor-gap:4px]">
        {tags.isError && (
          <div className="px-2 py-1.5 text-sm text-weeb-red">{errorText(tags.error)}</div>
        )}
        {!tags.isError && options.length === 0 && !tags.isFetching && (
          <div className="px-2 py-1.5 text-sm text-weeb-fg-muted">
            {search ? <>No tag matches “{search}”.</> : 'No tags yet.'}
          </div>
        )}
        {options.map((t) => (
          <ComboboxOption key={t.slug} value={t.slug} className="combo-option !items-center">
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium truncate">{t.name}</div>
              <div className="num !text-[11px] text-weeb-fg-muted truncate">{t.slug}</div>
            </div>
            {t.isAdult && <AdultChip/>}
            <CategoryChip category={t.category}/>
          </ComboboxOption>
        ))}
      </ComboboxOptions>
    </Combobox>
  )
}

interface TagFieldsProps {
  idPrefix: string
  form: TagForm
  errors: FormErrors
  onChange: (form: TagForm) => void
  // The tag being edited: its slug is fixed and it cannot be its own parent.
  editing?: string
  autoFocus?: boolean
}

// The tag's fields, for creating one from a source tag and for editing one.
export function TagFields({idPrefix, form, errors, onChange, editing, autoFocus}: TagFieldsProps) {
  const set = <K extends keyof TagForm>(key: K, value: TagForm[K]) => onChange({...form, [key]: value})
  const id = (name: string) => `${idPrefix}-${name}`
  const err = (name: keyof TagForm) => errors[name] && (
    <p id={id(`${name}-error`)} className="field-hint !text-weeb-red">{errors[name]}</p>
  )

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="field-label" htmlFor={id('name')}>Name</label>
          <input id={id('name')} className="field" value={form.name} autoFocus={autoFocus} maxLength={100}
                 aria-invalid={!!errors.name || undefined} aria-describedby={errors.name ? id('name-error') : undefined}
                 onChange={(e) => set('name', e.target.value)}/>
          {err('name')}
        </div>
        <div>
          <label className="field-label" htmlFor={id('slug')}>Slug</label>
          <input id={id('slug')} className="field num" value={form.slug} readOnly={!!editing} disabled={!!editing}
                 maxLength={100} spellCheck={false} autoComplete="off"
                 aria-invalid={!!errors.slug || undefined}
                 aria-describedby={errors.slug ? id('slug-error') : id('slug-hint')}
                 onChange={(e) => set('slug', e.target.value)}/>
          {errors.slug ? err('slug') : (
            <p id={id('slug-hint')} className="field-hint">
              {editing ? 'Slugs are fixed once created.' : 'Lowercase kebab-case, e.g. slice-of-life.'}
            </p>
          )}
        </div>
      </div>
      <div className="grid gap-4 grid-cols-2 items-end">
        <div>
          <label className="field-label" htmlFor={id('category')}>Category</label>
          <select id={id('category')} className="field" value={form.category}
                  aria-invalid={!!errors.category || undefined}
                  onChange={(e) => set('category', e.target.value)}>
            {!CATEGORIES.includes(form.category as typeof CATEGORIES[number]) && <option value="">Pick one</option>}
            {CATEGORIES.map((c) => <option key={c} value={c}>{c[0].toUpperCase() + c.slice(1)}</option>)}
          </select>
          {err('category')}
        </div>
        <label className="check h-9">
          <input type="checkbox" checked={form.isAdult} onChange={(e) => set('isAdult', e.target.checked)}/>
          Adult (18+)
        </label>
      </div>
      <div>
          <label className="field-label" htmlFor={id('parent')}>Parent <span className="text-weeb-fg-muted font-normal">(optional)</span></label>
          <div className="flex gap-2">
            <div className="flex-1 min-w-0">
              <TagPicker id={id('parent')} value={form.parentSlug || null} placeholder="None"
                         exclude={editing ? [editing] : []} invalid={!!errors.parentSlug}
                         describedBy={errors.parentSlug ? id('parentSlug-error') : undefined}
                         onChange={(slug) => set('parentSlug', slug ?? '')}/>
            </div>
            {form.parentSlug && (
              <button type="button" className="btn btn-ghost btn--sm shrink-0" onClick={() => set('parentSlug', '')}>
                Clear
              </button>
            )}
          </div>
          {err('parentSlug')}
      </div>
      <div>
        <label className="field-label" htmlFor={id('description')}>Description <span className="text-weeb-fg-muted font-normal">(optional)</span></label>
        <textarea id={id('description')} className="field" rows={2} value={form.description}
                  onChange={(e) => set('description', e.target.value)}/>
      </div>
    </div>
  )
}
