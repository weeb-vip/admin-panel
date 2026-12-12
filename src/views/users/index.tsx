import React, {useEffect, useState} from 'react'
import {useQuery} from '@tanstack/react-query'
import {useNavigate, useParams, useSearchParams} from 'react-router-dom'
import AdminGuard, {AdminRequired, SignInRequired} from '../../components/AdminGuard'
import {errorCode, listAccounts, PAGE_SIZE} from '../../services/api/admin'
import UsersTable from './UsersTable'
import UserDetail from './UserDetail'
import Pagination from './Pagination'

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
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold">Users</h1>
            <p className="text-sm text-gray-500 mt-1">Accounts, newest first. Select one to manage it.</p>
          </div>
          <div className="w-full sm:w-80">
            <label htmlFor="user-search" className="block text-xs font-medium text-gray-600 mb-1">
              Search by username or email
            </label>
            <input id="user-search" type="search" value={input} onChange={(e) => setInput(e.target.value)}
                   placeholder="e.g. alice or alice@example.com" autoComplete="off"
                   className="w-full border border-gray-300 rounded-md px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"/>
          </div>
        </div>

        <div className="border border-gray-200 rounded-lg bg-white">
          <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200">
            <h2 className="text-lg font-semibold">
              Accounts
              {data && <span className="ml-2 text-sm font-normal text-gray-500">{data.total.toLocaleString()}</span>}
            </h2>
            {accounts.isFetching && !accounts.isLoading && <span className="text-xs text-gray-400">Updating…</span>}
          </div>

          {accounts.isLoading && <p className="text-sm text-gray-500 p-4">Loading…</p>}
          {accounts.isError && (
            <div className="p-4">
              <p className="rounded-md bg-red-50 border border-red-200 p-3 text-sm text-red-800">
                Could not load accounts: {(accounts.error as Error).message}
                <button className="ml-3 text-red-900 underline" onClick={() => accounts.refetch()}>Try again</button>
              </p>
            </div>
          )}
          {data && data.items.length === 0 && !stale && (
            <p className="text-sm text-gray-500 p-4">
              {q ? <>No accounts match <span className="font-medium text-gray-700">“{q}”</span>.</> : 'No accounts yet.'}
            </p>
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
        </div>
      </div>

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
