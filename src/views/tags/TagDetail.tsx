import React, {useEffect, useRef, useState} from 'react'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import Button, {ButtonColor} from '../../components/Button'
import Chip from '../../components/Chip'
import ErrorBanner from '../../components/ErrorBanner'
import Loader from '../../components/Loader'
import SectionHeader from '../../components/SectionHeader'
import {errorCode, retryUnlessDenied} from '../../services/api/admin'
import {
  FormErrors,
  formFromTag,
  getTag,
  remapAlias,
  retaggedText,
  sourceLabel,
  TagAlias,
  TagForm,
  updateInput,
  updateTag,
  validateTagForm,
} from '../../services/api/tags'
import {errorText, formatDay, TagFields, TagPicker} from './shared'

interface Feedback {
  tone: 'success' | 'error'
  text: string
}

interface AliasRowProps {
  alias: TagAlias
  tagSlug: string
  onChanged: (text: string) => void
  onError: (text: string) => void
}

function AliasRow({alias, tagSlug, onChanged, onError}: AliasRowProps) {
  const [mode, setMode] = useState<'idle' | 'remap' | 'ignore'>('idle')
  const [target, setTarget] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const mutation = useMutation({
    mutationFn: () => remapAlias(alias.source, alias.sourceKey, mode === 'ignore' ? null : target, note),
    onSuccess: (change) => {
      setMode('idle')
      onChanged(change.ignored
        ? `Ignoring ${sourceLabel(alias.source)} ${alias.sourceKey}. ${retaggedText(change.retaggedTitles)}.`
        : `Moved ${sourceLabel(alias.source)} ${alias.sourceKey} to ${change.tag?.name ?? target}. ${retaggedText(change.retaggedTitles)}.`)
    },
    onError: (err) => onError(errorText(err)),
  })
  const label = `${sourceLabel(alias.source)} ${alias.sourceKey}`

  return (
    <li className="py-3 border-b border-weeb-border last:border-b-0">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Chip size="sm">{sourceLabel(alias.source)}</Chip>
            <span className="num text-[13px] text-weeb-fg [overflow-wrap:anywhere]">{alias.sourceKey}</span>
          </div>
          <div className="text-xs text-weeb-fg-muted mt-1">
            <span className="num">{alias.titleCount.toLocaleString()}</span> {alias.titleCount === 1 ? 'title' : 'titles'}
            {' · '}
            {alias.createdBy === 'seed' ? 'from the starting list' : <>by <span className="num">{alias.createdBy}</span></>}
            {' · '}
            <span title={formatDay(alias.updatedAt, true)}>{formatDay(alias.updatedAt)}</span>
          </div>
        </div>
        {mode === 'idle' && (
          <div className="flex gap-1.5 shrink-0">
            <Button color={ButtonColor.transparent} showLabel size="xs" label="Remap…" onClick={() => setMode('remap')}/>
            <Button color={ButtonColor.none} showLabel size="xs" label="Ignore" onClick={() => setMode('ignore')}/>
          </div>
        )}
      </div>

      {mode === 'remap' && (
        <form className="mt-3 inset p-3 space-y-3" aria-label={`Remap ${label}`} onSubmit={(e) => {
          e.preventDefault()
          if (target) mutation.mutate()
        }}>
          <div>
            <label className="field-label" htmlFor={`remap-${alias.source}-${alias.sourceKey}`}>Move to tag</label>
            <TagPicker id={`remap-${alias.source}-${alias.sourceKey}`} value={target} onChange={setTarget}
                       exclude={[tagSlug]} autoFocus/>
          </div>
          <div className="flex justify-end gap-2">
            <Button color={ButtonColor.transparent} showLabel size="xs" label="Cancel" onClick={() => setMode('idle')}/>
            <Button color={ButtonColor.blue} showLabel size="xs" type="submit" label="Move" loading={mutation.isLoading}
                    disabled={!target || mutation.isLoading} onClick={() => undefined}/>
          </div>
        </form>
      )}

      {mode === 'ignore' && (
        <form className="mt-3 inset p-3 space-y-3" aria-label={`Ignore ${label}`} onSubmit={(e) => {
          e.preventDefault()
          mutation.mutate()
        }}>
          <div>
            <label className="field-label" htmlFor={`ignore-${alias.source}-${alias.sourceKey}`}>
              Note <span className="text-weeb-fg-muted font-normal">(optional)</span>
            </label>
            <input id={`ignore-${alias.source}-${alias.sourceKey}`} className="field" value={note} autoFocus
                   onChange={(e) => setNote(e.target.value)}/>
            <p className="field-hint">Titles stop getting this tag from {sourceLabel(alias.source)}.</p>
          </div>
          <div className="flex justify-end gap-2">
            <Button color={ButtonColor.transparent} showLabel size="xs" label="Cancel" onClick={() => setMode('idle')}/>
            <Button color={ButtonColor.red} showLabel size="xs" type="submit" label="Ignore" loading={mutation.isLoading}
                    disabled={mutation.isLoading} onClick={() => undefined}/>
          </div>
        </form>
      )}
    </li>
  )
}

interface Props {
  slug: string
  onClose: () => void
}

export default function TagDetail({slug, onClose}: Props) {
  const queryClient = useQueryClient()
  const closeRef = useRef<HTMLButtonElement>(null)
  const [form, setForm] = useState<TagForm | null>(null)
  const [errors, setErrors] = useState<FormErrors>({})
  const [feedback, setFeedback] = useState<Feedback | null>(null)

  const tag = useQuery({
    queryKey: ['taxonomy-tag', slug],
    queryFn: () => getTag(slug),
    retry: retryUnlessDenied,
  })
  const t = tag.data

  useEffect(() => {
    setFeedback(null)
    setErrors({})
    setForm(null)
    closeRef.current?.focus()
  }, [slug])

  // The form starts from the loaded tag, and again after a save.
  useEffect(() => {
    if (t && !form) setForm(formFromTag(t))
  }, [t, form])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const refresh = () => {
    queryClient.invalidateQueries(['taxonomy-tag', slug])
    queryClient.invalidateQueries(['taxonomy-tags'])
  }

  const save = useMutation({
    mutationFn: () => updateTag(slug, updateInput(t!, form!)),
    onMutate: () => setFeedback(null),
    onSuccess: (updated) => {
      queryClient.setQueryData(['taxonomy-tag', slug], {...t, ...updated})
      setForm(formFromTag(updated))
      setFeedback({tone: 'success', text: `Saved ${updated.name}.`})
      refresh()
    },
    onError: (err) => setFeedback({tone: 'error', text: errorText(err)}),
  })

  const changes = t && form ? updateInput(t, form) : {}
  const dirty = Object.keys(changes).length > 0
  const submit = () => {
    if (!form) return
    const found = validateTagForm(form, slug)
    setErrors(found)
    if (Object.keys(found).length === 0 && dirty) save.mutate()
  }

  const code = errorCode(tag.error)

  return (
    <div className="fixed inset-0 flex justify-end" style={{zIndex: 'var(--weeb-z-modal)'}}>
      <div className="weeb-overlay-backdrop" onClick={onClose} aria-hidden="true"/>
      <aside role="dialog" aria-modal="true" aria-labelledby="tag-detail-title" className="sheet">
        <div className="sheet-head">
          <div className="min-w-0">
            <h2 id="tag-detail-title" className="text-[15px] font-semibold leading-snug truncate">
              {t ? t.name : 'Tag'}
            </h2>
            <div className="num !text-[11px] text-weeb-fg-muted truncate">{slug}</div>
          </div>
          <button ref={closeRef} onClick={onClose} aria-label="Close" className="weeb-modal-close !static shrink-0">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                 strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18"/>
              <line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>

        <div className="px-5 py-5 space-y-6">
          {tag.isLoading && <Loader/>}
          {tag.isError && (
            <ErrorBanner message={code === 'UNAUTHORIZED' ? 'Your session has expired. Sign in again.'
              : code === 'FORBIDDEN' ? 'This needs the admin role.'
                : `Could not load this tag: ${(tag.error as Error).message}`}/>
          )}
          {tag.isSuccess && !t && <p className="text-sm text-weeb-fg-muted">No tag with this slug.</p>}

          {t && (
            <>
              <dl className="dl">
                <dt>Titles</dt>
                <dd className="num">{t.titleCount.toLocaleString()}</dd>
                <dt>Aliases</dt>
                <dd className="num">{t.aliasCount.toLocaleString()}</dd>
                <dt>Updated</dt>
                <dd className="num !text-[13px]">{formatDay(t.updatedAt, true)}</dd>
              </dl>

              {feedback && (
                <ErrorBanner role="status" severity={feedback.tone === 'success' ? 'success' : 'error'}
                             message={feedback.text}/>
              )}

              {form && (
                <section aria-labelledby="tag-edit-title">
                  <SectionHeader title="Details" eyebrow as="h3" id="tag-edit-title"/>
                  <form onSubmit={(e) => {
                    e.preventDefault()
                    submit()
                  }}>
                    <TagFields idPrefix="edit" form={form} errors={errors} editing={slug} onChange={(next) => {
                      setForm(next)
                      if (Object.keys(errors).length) setErrors(validateTagForm(next, slug))
                    }}/>
                    <div className="flex justify-end gap-2 mt-4">
                      <Button color={ButtonColor.transparent} showLabel label="Reset" disabled={!dirty || save.isLoading}
                              onClick={() => {
                                setForm(formFromTag(t))
                                setErrors({})
                              }}/>
                      <Button color={ButtonColor.blue} showLabel type="submit" label="Save" loading={save.isLoading}
                              disabled={!dirty || save.isLoading} onClick={() => undefined}/>
                    </div>
                  </form>
                </section>
              )}

              <section aria-labelledby="tag-aliases-title">
                <SectionHeader title={`Source tags (${t.aliases.length})`} eyebrow as="h3" id="tag-aliases-title"/>
                {t.aliases.length === 0
                  ? <p className="text-sm text-weeb-fg-muted">No source tag maps here yet. Map one from the review queue.</p>
                  : (
                    <ul className="inset px-4">
                      {t.aliases.map((a) => (
                        <AliasRow key={`${a.source}\u0000${a.sourceKey}`} alias={a} tagSlug={slug}
                                  onChanged={(text) => {
                                    setFeedback({tone: 'success', text})
                                    refresh()
                                    queryClient.invalidateQueries(['unmapped-tags'])
                                  }}
                                  onError={(text) => setFeedback({tone: 'error', text})}/>
                      ))}
                    </ul>
                  )}
              </section>
            </>
          )}
        </div>
      </aside>
    </div>
  )
}
