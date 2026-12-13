import React from 'react'
import {useQuery} from '@tanstack/react-query'
import {useNavigate, useParams, useSearchParams} from 'react-router-dom'
import AdminGuard, {AdminRequired, SignInRequired} from '../../components/AdminGuard'
import PageHeader from '../../components/PageHeader'
import {errorCode, retryUnlessDenied} from '../../services/api/admin'
import {listUnmapped} from '../../services/api/tags'
import ReviewQueue from './ReviewQueue'
import TagsList from './TagsList'
import TagDetail from './TagDetail'

type Tab = 'queue' | 'tags'

function TagsPage() {
  const navigate = useNavigate()
  const {slug} = useParams()
  const [params] = useSearchParams()
  // A tag open in the sheet belongs to the Tags tab.
  const tab: Tab = slug || params.get('tab') === 'tags' ? 'tags' : 'queue'

  // The queue's size for its tab, and the permission check for the page:
  // every tag field is admin only, so one answer covers them all.
  const head = useQuery({
    queryKey: ['unmapped-tags', 'count'],
    queryFn: () => listUnmapped('', '', 1, 1),
    retry: retryUnlessDenied,
  })
  const code = errorCode(head.error)
  if (code === 'UNAUTHORIZED') return <SignInRequired expired/>
  if (code === 'FORBIDDEN') return <AdminRequired/>

  const switchTab = (next: Tab) => {
    // Filters are per tab; start the other one clean.
    navigate(next === 'tags' ? '/tags?tab=tags' : '/tags')
  }
  const suffix = params.toString() ? `?${params.toString()}` : ''
  const queued = head.data?.total

  return (
    <>
      <PageHeader
        title="Tags"
        description="One tag list for anime and manga. Map each source's tags onto it, or ignore them; titles are retagged as you go."
      />

      <div className="tabs-underline mb-5" role="tablist" aria-label="Tags">
        <button type="button" role="tab" aria-selected={tab === 'queue'} aria-controls="tags-panel"
                className={`tab-underline ${tab === 'queue' ? 'selected' : ''}`} onClick={() => switchTab('queue')}>
          Review queue
          {queued != null && queued > 0 && (
            <span className="chip chip--sm chip--mono ml-2 align-middle">{queued.toLocaleString()}</span>
          )}
        </button>
        <button type="button" role="tab" aria-selected={tab === 'tags'} aria-controls="tags-panel"
                className={`tab-underline ${tab === 'tags' ? 'selected' : ''}`} onClick={() => switchTab('tags')}>
          Tags
        </button>
      </div>

      <div id="tags-panel" role="tabpanel">
        {tab === 'queue'
          ? <ReviewQueue/>
          : <TagsList selected={slug ?? null}
                      onSelect={(s) => navigate(`/tags/${encodeURIComponent(s)}${suffix}`)}/>}
      </div>

      {slug && (
        <TagDetail slug={slug} onClose={() => {
          const next = new URLSearchParams(params)
          next.set('tab', 'tags')
          navigate(`/tags?${next.toString()}`)
        }}/>
      )}
    </>
  )
}

export default function Tags() {
  return (
    <AdminGuard>
      <TagsPage/>
    </AdminGuard>
  )
}
