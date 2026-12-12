import React, {useEffect, useState} from 'react'
import {useQuery} from '@tanstack/react-query'
import {useNavigate, useParams, useSearchParams} from 'react-router-dom'
import AdminGuard, {AdminRequired, SignInRequired} from '../../components/AdminGuard'
import {errorCode, listAccounts, PAGE_SIZE} from '../../services/api/admin'
import UsersTable from './UsersTable'
import UserDetail from './UserDetail'
import Pagination from './Pagination'
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome'
import {faMagnifyingGlass, faUsers} from '@fortawesome/free-solid-svg-icons'
import PageHeader from '../../components/PageHeader'
import Panel from '../../components/Panel'
import Loader from '../../components/Loader'
import ErrorBanner from '../../components/ErrorBanner'
import EmptyState from '../../components/EmptyState'

function useDebounced<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(t)
  }, [value, delay])
  return debounced
}

function UsersPage() {
  const navigate = useNavigate()
  const {id: selectedId} = useParams()
  // Search and page live in the URL so they survive opening a user and
  // reloading.
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const page = Math.max(1, parseInt(params.get('page') ?? '1', 10) || 1)
  const [input, setInput] = useState(q)
  const search = useDebounced(input.trim(), 300)

  useEffect(() => {
    if (search === q) return
    const next = new URLSearchParams(params)
    if (search) next.set('q', search)
    else next.delete('q')
    next.delete('page')
    setParams(next, {replace: true})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search])

  const accounts = useQuery({
    queryKey: ['admin-accounts', q, page],
    queryFn: () => listAccounts(q, page),
    keepPreviousData: true,
    retry: (count, err) => !['UNAUTHORIZED', 'FORBIDDEN'].includes(errorCode(err) ?? '') && count < 1,
  })

  const code = errorCode(accounts.error)
  if (code === 'UNAUTHORIZED') return <SignInRequired expired/>
  if (code === 'FORBIDDEN') return <AdminRequired/>

  const setPage = (p: number) => {
    const next = new URLSearchParams(params)
    if (p > 1) next.set('page', String(p))
    else next.delete('page')
    setParams(next)
  }

  const suffix = params.toString() ? `?${params.toString()}` : ''
  const open = (id: string) => navigate(`/users/${encodeURIComponent(id)}${suffix}`)
  const close = () => navigate(`/users${suffix}`)

  // keepPreviousData keeps the last page around; don't show it under an error.
  const data = accounts.isError ? undefined : accounts.data
  const stale = accounts.isPreviousData
  const pages = data ? Math.max(1, Math.ceil(data.total / (data.limit || PAGE_SIZE))) : 1

  return (
    <>
      <PageHeader
        title="Users"
        description="Accounts, newest first. Select one to manage it."
        actions={
          <div className="w-full sm:w-80">
            <label htmlFor="user-search" className="field-label">
              Search by username or email
            </label>
            <div className="field-wrap">
              <FontAwesomeIcon icon={faMagnifyingGlass} className="field-icon" aria-hidden="true"/>
              <input id="user-search" type="search" value={input} onChange={(e) => setInput(e.target.value)}
                     placeholder="e.g. alice or alice@example.com" autoComplete="off"
                     className="field has-icon"/>
            </div>
          </div>
        }
      />

      <Panel
        padded={false}
        className="overflow-hidden"
        title={<>Accounts{data && <span className="chip chip--sm chip--mono ml-2 align-middle">{data.total.toLocaleString()}</span>}</>}
        actions={accounts.isFetching && !accounts.isLoading
          ? <Loader size="sm" block={false} label="Updating…"/>
          : undefined}
      >
        {accounts.isLoading && <Loader/>}
        {accounts.isError && (
          <div className="p-4">
            <ErrorBanner message="Could not load accounts" detail={(accounts.error as Error).message}
                         onRetry={() => accounts.refetch()}/>
          </div>
        )}
        {data && data.items.length === 0 && !stale && (
          <EmptyState icon={faUsers}
                      heading={q ? 'No matches' : 'No accounts yet'}
                      message={q ? <>No accounts match <span className="text-weeb-fg">“{q}”</span>.</> : undefined}/>
        )}
        {data && data.items.length > 0 && (
          <>
            <div className={`overflow-x-auto transition-opacity ${stale ? 'opacity-60' : ''}`} aria-busy={stale}>
              <UsersTable accounts={data.items} selectedId={selectedId ?? null} onSelect={open}/>
            </div>
            <Pagination page={data.page || page} pages={pages} total={data.total} limit={data.limit || PAGE_SIZE}
                        shown={data.items.length} onPage={setPage}/>
          </>
        )}
      </Panel>

      {selectedId && <UserDetail id={selectedId} onClose={close}/>}
    </>
  )
}

export default function Users() {
  return (
    <AdminGuard>
      <UsersPage/>
    </AdminGuard>
  )
}
