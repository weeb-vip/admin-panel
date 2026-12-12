import React from 'react'
import {Link, useSearchParams} from 'react-router-dom'
import {useQuery} from '@tanstack/react-query'
import {format, parseISO} from 'date-fns'
import {faClockRotateLeft} from '@fortawesome/free-solid-svg-icons'
import AdminGuard, {AdminRequired, SignInRequired} from '../../components/AdminGuard'
import PageHeader from '../../components/PageHeader'
import Panel from '../../components/Panel'
import Loader from '../../components/Loader'
import EmptyState from '../../components/EmptyState'
import ErrorBanner from '../../components/ErrorBanner'
import {errorCode, getAuditLog, retryUnlessDenied} from '../../services/api/admin'
import {actorName, describeAction, targetName} from '../../services/audit'

const PAGE = 25

// The admin audit trail, newest first. Paged by cursor: ?before=<id of the
// last entry on the previous page>. One extra entry is fetched to know
// whether there is an older page at all.
function AuditLog() {
  const [params, setParams] = useSearchParams()
  const before = params.get('before')
  const log = useQuery({
    queryKey: ['admin-audit-log', before],
    queryFn: () => getAuditLog(PAGE + 1, before),
    keepPreviousData: true,
    retry: retryUnlessDenied,
  })

  const code = errorCode(log.error)
  if (code === 'UNAUTHORIZED') return <SignInRequired expired/>
  if (code === 'FORBIDDEN') return <AdminRequired/>

  const rows = log.isError ? [] : (log.data ?? []).slice(0, PAGE)
  const hasOlder = (log.data?.length ?? 0) > PAGE
  const older = () => {
    const next = new URLSearchParams(params)
    next.set('before', rows[rows.length - 1].id)
    setParams(next)
  }
  const newest = () => {
    const next = new URLSearchParams(params)
    next.delete('before')
    setParams(next)
  }

  return (
    <>
      <PageHeader title="Audit log"
                  description="Every action an admin takes on an account: role changes, disabling, verifying and password resets."/>
      <Panel padded={false}
             title={before ? 'Older entries' : 'Latest entries'}
             actions={log.isFetching && !log.isLoading ? <Loader size="sm" block={false}/> : undefined}
             footer={rows.length > 0 && (before || hasOlder) ? (
               <div className="flex items-center gap-2 justify-end">
                 {before && <button type="button" className="btn btn-ghost btn--sm" onClick={newest}>Newest</button>}
                 <button type="button" className="btn btn-ghost btn--sm" onClick={older} disabled={!hasOlder || log.isFetching}>
                   Older
                 </button>
               </div>
             ) : undefined}>
        {log.isLoading ? <Loader/> : log.isError ? (
          <div className="p-4">
            <ErrorBanner message="Couldn't load the audit log" detail={(log.error as Error).message} onRetry={() => log.refetch()}/>
          </div>
        ) : !rows.length ? (
          <EmptyState icon={faClockRotateLeft} heading={before ? 'No older entries' : 'No admin actions yet'}
                      message={before ? undefined : 'Actions taken from the Users page are recorded here.'}
                      action={before ? <button type="button" className="link" onClick={newest}>Back to the newest</button> : undefined}/>
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
              <tr>
                <th scope="col">When</th>
                <th scope="col">Admin</th>
                <th scope="col">Action</th>
                <th scope="col">Account</th>
              </tr>
              </thead>
              <tbody>
              {rows.map((entry) => {
                const target = targetName(entry)
                return (
                  <tr key={entry.id}>
                    <td className="num text-weeb-fg-secondary whitespace-nowrap">
                      <time dateTime={entry.at}>{format(parseISO(entry.at), 'd MMM yyyy, HH:mm')}</time>
                    </td>
                    <td className="font-medium">
                      <Link className="link link--quiet" to={`/users/${encodeURIComponent(entry.actorID)}`}>{actorName(entry)}</Link>
                    </td>
                    <td className="text-weeb-fg-secondary">{describeAction(entry)}</td>
                    <td>
                      {target && entry.targetID
                        ? <Link className="link link--quiet" to={`/users/${encodeURIComponent(entry.targetID)}`}>{target}</Link>
                        : <span className="muted">–</span>}
                    </td>
                  </tr>
                )
              })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  )
}

export default function AuditPage() {
  return <AdminGuard><AuditLog/></AdminGuard>
}
