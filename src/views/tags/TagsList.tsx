import React, {useEffect, useState} from 'react'
import {useQuery} from '@tanstack/react-query'
import {useSearchParams} from 'react-router-dom'
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome'
import {faMagnifyingGlass, faTags} from '@fortawesome/free-solid-svg-icons'
import Panel from '../../components/Panel'
import Loader from '../../components/Loader'
import ErrorBanner from '../../components/ErrorBanner'
import EmptyState from '../../components/EmptyState'
import Chip from '../../components/Chip'
import Pagination from '../users/Pagination'
import {retryUnlessDenied} from '../../services/api/admin'
import {CATEGORIES, listTags, TAG_PAGE_SIZE} from '../../services/api/tags'
import {AdultChip, CategoryChip, errorText, useDebounced} from './shared'

interface Props {
  selected: string | null
  onSelect: (slug: string) => void
}

export default function TagsList({selected, onSelect}: Props) {
  const [params, setParams] = useSearchParams()
  const category = params.get('category') ?? ''
  const q = params.get('q') ?? ''
  const page = Math.max(1, parseInt(params.get('page') ?? '1', 10) || 1)
  const [input, setInput] = useState(q)
  const search = useDebounced(input.trim(), 300)

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    if (key !== 'page') next.delete('page')
    setParams(next, {replace: key !== 'page'})
  }

  useEffect(() => {
    if (search !== q) setParam('q', search)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search])

  const tags = useQuery({
    queryKey: ['taxonomy-tags', 'list', category, q, page],
    queryFn: () => listTags(q, category, page),
    keepPreviousData: true,
    retry: retryUnlessDenied,
  })

  const data = tags.isError ? undefined : tags.data
  const stale = tags.isPreviousData
  const pages = data ? Math.max(1, Math.ceil(data.total / (data.perPage || TAG_PAGE_SIZE))) : 1

  return (
    <>
      <div className="seg mb-4 flex-wrap" role="group" aria-label="Category">
        <Chip selected={!category} ariaPressed={!category} onClick={() => setParam('category', '')}>All</Chip>
        {CATEGORIES.map((c) => (
          <Chip key={c} selected={category === c} ariaPressed={category === c} onClick={() => setParam('category', c)}>
            {c[0].toUpperCase() + c.slice(1)}
          </Chip>
        ))}
      </div>

      <Panel
        padded={false}
        className="overflow-hidden"
        title={<>Tags{data && <span className="chip chip--sm chip--mono ml-2 align-middle">{data.total.toLocaleString()}</span>}</>}
        actions={
          <div className="flex flex-wrap items-center gap-2 max-sm:w-full">
            {tags.isFetching && !tags.isLoading && <Loader size="sm" block={false} label="Updating…"/>}
            <div className="field-wrap w-full sm:w-64">
              <label htmlFor="tag-search" className="sr-only">Search tags</label>
              <FontAwesomeIcon icon={faMagnifyingGlass} className="field-icon" aria-hidden="true"/>
              <input id="tag-search" type="search" value={input} onChange={(e) => setInput(e.target.value)}
                     placeholder="Search name or slug" autoComplete="off" className="field field--sm has-icon"/>
            </div>
          </div>
        }
      >
        {tags.isLoading && <Loader/>}
        {tags.isError && (
          <div className="p-4">
            <ErrorBanner message="Could not load tags" detail={errorText(tags.error)} onRetry={() => tags.refetch()}/>
          </div>
        )}
        {data && data.items.length === 0 && !stale && (
          <EmptyState icon={faTags}
                      heading={q || category ? 'No matches' : 'No tags yet'}
                      message={q || category ? 'No tag matches these filters.' : 'Create tags from the review queue.'}/>
        )}
        {data && data.items.length > 0 && (
          <>
            <div className={`overflow-x-auto transition-opacity ${stale ? 'opacity-60' : ''}`} aria-busy={stale}>
              <table className="data-table">
                <thead>
                <tr>
                  <th scope="col">Tag</th>
                  <th scope="col" className="hidden sm:table-cell">Category</th>
                  <th scope="col" className="hidden md:table-cell">Parent</th>
                  <th scope="col" className="text-right">Aliases</th>
                  <th scope="col" className="text-right">Titles</th>
                </tr>
                </thead>
                <tbody>
                {data.items.map((t) => (
                  <tr key={t.slug} className={`is-clickable ${selected === t.slug ? 'is-selected' : ''}`}
                      onClick={() => onSelect(t.slug)}>
                    <td>
                      <div className="flex items-center gap-2">
                        <button className="link text-left [overflow-wrap:anywhere]" aria-label={`Open ${t.name}`}
                                onClick={(e) => {
                                  e.stopPropagation()
                                  onSelect(t.slug)
                                }}>
                          {t.name}
                        </button>
                        {t.isAdult && <AdultChip/>}
                      </div>
                      <div className="num !text-[11px] text-weeb-fg-muted mt-0.5">{t.slug}</div>
                      <div className="sm:hidden mt-1"><CategoryChip category={t.category}/></div>
                    </td>
                    <td className="hidden sm:table-cell"><CategoryChip category={t.category}/></td>
                    <td className="num text-weeb-fg-secondary hidden md:table-cell">
                      {t.parentSlug ?? <span className="text-weeb-fg-muted">—</span>}
                    </td>
                    <td className={`num text-right ${t.aliasCount === 0 ? 'text-weeb-fg-muted' : ''}`}>{t.aliasCount.toLocaleString()}</td>
                    <td className={`num text-right ${t.titleCount === 0 ? 'text-weeb-fg-muted' : ''}`}>{t.titleCount.toLocaleString()}</td>
                  </tr>
                ))}
                </tbody>
              </table>
            </div>
            <Pagination page={data.page || page} pages={pages} total={data.total} limit={data.perPage || TAG_PAGE_SIZE}
                        shown={data.items.length} onPage={(p) => setParam('page', p > 1 ? String(p) : '')}/>
          </>
        )}
      </Panel>
    </>
  )
}
