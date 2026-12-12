import React, {useMemo} from 'react'
import {Link} from 'react-router-dom'
import {useQuery} from '@tanstack/react-query'
import {ClientError} from 'graphql-request'
import {format, parseISO, subDays} from 'date-fns'
import {faCloudArrowDown, faClockRotateLeft, faLock} from '@fortawesome/free-solid-svg-icons'
import PageHeader from '../../components/PageHeader'
import Panel from '../../components/Panel'
import Chip from '../../components/Chip'
import Loader from '../../components/Loader'
import EmptyState from '../../components/EmptyState'
import ErrorBanner from '../../components/ErrorBanner'
import {useSession} from '../../components/AdminGuard'
import {hasRole} from '../../services/session'
import {
  ADMIN_ROLE,
  AccountStats,
  errorCode,
  getAccountStats,
  getAuditLog,
  getCatalogueStats,
  retryUnlessDenied,
} from '../../services/api/admin'
import {ScrapeRun} from '../../services/api/scrapes'
import {LIVE_INTERVAL, runningRuns, useScrapeRuns, useSeasonBacklog} from '../../services/live'
import {Season, startsIn, upcomingSeason} from '../../services/season'
import {actorName, describeAction, targetName} from '../../services/audit'
import {ago, commandLine, pct, plural, runDuration, shortReason, startedBy, STATUS_TONE, when} from './format'

// graphql-request's ClientError message carries the whole request and
// response; the first GraphQL error's message is the part worth showing.
const errorText = (err: unknown): string => {
  if (err instanceof ClientError) return err.response.errors?.[0]?.message ?? `Request failed (${err.response.status})`
  return err instanceof Error ? err.message : String(err)
}
const denied = (err: unknown) => ['UNAUTHORIZED', 'FORBIDDEN'].includes(errorCode(err) ?? '')

// ---------------------------------------------------------------- data hooks

// Fourteen days, so this week can be compared with the one before.
function useAccountStats(enabled: boolean) {
  return useQuery({
    queryKey: ['admin-account-stats', 14],
    queryFn: () => getAccountStats(14),
    enabled,
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
    retry: retryUnlessDenied,
  })
}

interface Week {
  days: AccountStats['signupsPerDay']
  thisWeek: number
  lastWeek: number
}

const splitWeeks = (stats: AccountStats): Week => {
  const days = stats.signupsPerDay.slice(-7)
  const before = stats.signupsPerDay.slice(0, -7)
  const sum = (xs: { count: number }[]) => xs.reduce((n, d) => n + d.count, 0)
  return {days, thisWeek: sum(days), lastWeek: sum(before)}
}

// --------------------------------------------------------------- the cards

function CardShell({to, label, chip, alert, children}: {
  to: string, label: string, chip?: React.ReactNode, alert?: boolean, children: React.ReactNode
}) {
  return (
    <Link to={to} className={`ov-card ${alert ? 'ov-card--alert' : ''}`}>
      <span className="ov-card-head">{label}{chip}</span>
      {children}
    </Link>
  )
}

function CardLoading() {
  return <Loader size="sm" block={false} label="Loading…"/>
}

function CardError({message}: { message: string }) {
  return (
    <>
      <span className="ov-card-title">Couldn't load this</span>
      <span className="ov-card-sub ov-card-sub--bad">{message}</span>
    </>
  )
}

function ScrapesCard({runs, isLoading, error}: { runs?: ScrapeRun[], isLoading: boolean, error: unknown }) {
  const running = runningRuns(runs)
  const last = runs?.[0]
  const chip = running.length
    ? <Chip tone="accent" size="sm" live>running</Chip>
    : runs ? <Chip size="sm">idle</Chip> : undefined
  return (
    <CardShell to="/scrapes" label="Scrapes" chip={chip}>
      {isLoading ? <CardLoading/> : error ? <CardError message={errorText(error)}/> : running.length ? (
        <>
          <span className="ov-card-title">{running[0].summary || running[0].name}</span>
          <span className="ov-card-sub">
            {runDuration(running[0])} · started by {startedBy(running[0])}
            {running.length > 1 && ` · and ${plural(running.length - 1, 'more run')}`}
          </span>
        </>
      ) : last ? (
        <>
          <span className="ov-card-title">Nothing running</span>
          <span className="ov-card-sub">
            Last: {last.summary || last.name}, {last.status} {ago(last.createdAt)}
          </span>
        </>
      ) : (
        <>
          <span className="ov-card-title">No scrape runs yet</span>
          <span className="ov-card-sub">Start one from the Scrapes page.</span>
        </>
      )}
    </CardShell>
  )
}

function FailuresCard({runs, isLoading, error}: { runs?: ScrapeRun[], isLoading: boolean, error: unknown }) {
  const failed = useMemo(() => {
    const since = subDays(new Date(), 7).getTime()
    return (runs ?? []).filter((r) => r.status === 'failed' && parseISO(r.createdAt).getTime() >= since)
  }, [runs])
  const titles = [...new Set(failed.map((r) => r.summary || r.name))]
  const reasons = [...new Set(failed.map((r) => shortReason(r.reason)))]
  const chip = runs
    ? failed.length
      ? <Chip tone="red" size="sm">{failed.length} failed</Chip>
      : <Chip tone="green" size="sm">none</Chip>
    : undefined
  return (
    <CardShell to="/scrapes" label="Failed runs, last 7 days" chip={chip} alert={failed.length > 0}>
      {isLoading ? <CardLoading/> : error ? <CardError message={errorText(error)}/> : failed.length ? (
        <>
          <span className="ov-card-title">
            {titles.slice(0, 2).join(', ')}{titles.length > 2 && `, and ${titles.length - 2} more`}
          </span>
          <span className="ov-card-sub ov-card-sub--bad">{reasons.slice(0, 3).join(' · ')}</span>
        </>
      ) : (
        <>
          <span className="ov-card-title">No failed runs</span>
          <span className="ov-card-sub">
            {runs?.length ? 'Every scrape in the last 7 days finished or is still going.' : 'Nothing has run yet.'}
          </span>
        </>
      )}
    </CardShell>
  )
}

function BacklogCard({season}: { season: Season }) {
  const backlog = useSeasonBacklog(season)
  const data = backlog.data
  const chip = data && data.total > 0
    ? data.unlinked
      ? <Chip tone="amber" size="sm">{data.unlinked.toLocaleString()} unlinked</Chip>
      : <Chip tone="green" size="sm">all linked</Chip>
    : undefined
  return (
    <CardShell to={`/seasonal?season=${season.key}`} label="TheTVDB backlog" chip={chip}>
      {backlog.isLoading ? <CardLoading/> : backlog.isError ? <CardError message={errorText(backlog.error)}/> : !data?.total ? (
        <>
          <span className="ov-card-title">No {season.label} anime yet</span>
          <span className="ov-card-sub">Scrape the season to fill the backlog.</span>
        </>
      ) : (
        <>
          <span className="ov-card-title">
            {season.label} · {data.linked.toLocaleString()} of {data.total.toLocaleString()} linked
          </span>
          <span className="ov-meter" role="img"
                aria-label={`${data.linked} of ${data.total} linked, ${data.unlinked} unlinked`}>
            {data.linked > 0 && <span className="ov-meter-done" style={{width: `${(data.linked / data.total) * 100}%`}}/>}
            {data.unlinked > 0 && <span className="ov-meter-todo" style={{width: `${(data.unlinked / data.total) * 100}%`}}/>}
          </span>
        </>
      )}
    </CardShell>
  )
}

function AccountsCard({isAdmin, stats}: { isAdmin: boolean, stats: ReturnType<typeof useAccountStats> }) {
  if (!isAdmin) {
    return (
      <div className="ov-card">
        <span className="ov-card-head">Accounts</span>
        <span className="ov-card-title">Admins only</span>
        <span className="ov-card-sub">Sign in with the admin role to see sign-ups.</span>
      </div>
    )
  }
  const week = stats.data ? splitWeeks(stats.data) : null
  let trend: React.ReactNode = null
  if (week) {
    if (week.lastWeek === 0) {
      trend = <span className="ov-card-sub">None the week before</span>
    } else {
      const change = Math.round(((week.thisWeek - week.lastWeek) / week.lastWeek) * 100)
      trend = change === 0
        ? <span className="ov-card-sub">Same as the week before</span>
        : <span className={`ov-card-sub ${change > 0 ? 'ov-card-sub--good' : ''}`}>
            {change > 0 ? '+' : '−'}{Math.abs(change)}% on the week before
          </span>
    }
  }
  return (
    <CardShell to="/users" label="Accounts"
               chip={stats.data ? <Chip size="sm" tone={stats.data.unverified ? 'amber' : 'neutral'}>{stats.data.unverified.toLocaleString()} unverified</Chip> : undefined}>
      {stats.isLoading ? <CardLoading/> : stats.isError ? (
        <CardError message={denied(stats.error) ? 'Your session no longer has the admin role.' : errorText(stats.error)}/>
      ) : week && (
        <>
          <span className="ov-card-title">{plural(week.thisWeek, 'sign-up')} this week</span>
          {trend}
        </>
      )}
    </CardShell>
  )
}

// ---------------------------------------------------------- the sections

function RecentScrapes({runs, isLoading, error, refetch}: {
  runs?: ScrapeRun[], isLoading: boolean, error: unknown, refetch: () => void
}) {
  const rows = (runs ?? []).slice(0, 5)
  return (
    <Panel title="Recent scrapes" titleId="ov-runs" padded={false}
           actions={<Link to="/scrapes" className="link text-[13px]">All runs and logs</Link>}>
      {isLoading ? <Loader/> : error ? (
        <div className="p-4"><ErrorBanner message="Couldn't load scrape runs" detail={errorText(error)} onRetry={refetch}/></div>
      ) : !rows.length ? (
        <EmptyState icon={faCloudArrowDown} heading="No scrape runs yet" message="Runs started from Scrapes, and scheduled ones, show up here."/>
      ) : (
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
            <tr>
              <th scope="col">Status</th>
              <th scope="col">Scrape</th>
              <th scope="col" className="max-sm:hidden">Started</th>
              <th scope="col" className="max-sm:hidden">Took</th>
              <th scope="col" className="max-sm:hidden">By</th>
            </tr>
            </thead>
            <tbody>
            {rows.map((run) => (
              <tr key={run.name}>
                <td><Chip size="sm" dot live={run.status === 'running'} tone={STATUS_TONE[run.status]}>{run.status}</Chip></td>
                <td className="sm:min-w-[14rem]">
                  <div className="font-medium">{run.summary || run.name}</div>
                  {run.status === 'failed' && run.reason
                    ? <div className="text-xs text-weeb-red mt-0.5">{run.reason}</div>
                    : <div className="num text-xs text-weeb-fg-muted mt-0.5 break-words">{commandLine(run)}</div>}
                  <div className="sm:hidden text-xs text-weeb-fg-secondary mt-1">
                    {ago(run.createdAt)} · took {runDuration(run)} · {startedBy(run)}
                  </div>
                </td>
                <td className="max-sm:hidden num text-weeb-fg-secondary whitespace-nowrap" title={format(parseISO(run.createdAt), 'PPpp')}>{ago(run.createdAt)}</td>
                <td className="max-sm:hidden num text-weeb-fg-secondary whitespace-nowrap">{runDuration(run)}</td>
                <td className="max-sm:hidden text-weeb-fg-secondary">{startedBy(run)}</td>
              </tr>
            ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  )
}

function AdminsOnly({what}: { what: string }) {
  return <EmptyState icon={faLock} heading="Admins only" message={`Sign in with the admin role to see ${what}.`}/>
}

function Catalogue({isAdmin}: { isAdmin: boolean }) {
  const stats = useQuery({
    queryKey: ['admin-catalogue-stats', 7],
    queryFn: () => getCatalogueStats(7),
    enabled: isAdmin,
    staleTime: 5 * 60_000,
    retry: retryUnlessDenied,
  })
  const added = (n: number) => n
    ? <div className="ov-stat-sub ov-stat-sub--up">+{n.toLocaleString()} this week</div>
    : <div className="ov-stat-sub">none added this week</div>
  const d = stats.data
  return (
    <Panel title="Catalogue" titleId="ov-catalogue">
      {!isAdmin ? <AdminsOnly what="catalogue counts"/> : stats.isLoading ? <Loader/> : stats.isError ? (
        <ErrorBanner message="Couldn't load catalogue counts" detail={errorText(stats.error)} onRetry={() => stats.refetch()}/>
      ) : d && (
        <div className="ov-stats">
          <div className="ov-stat">
            <div className="ov-stat-label">Anime</div>
            <div className="stat-value">{d.anime.toLocaleString()}</div>
            {added(d.animeAdded)}
          </div>
          <div className="ov-stat">
            <div className="ov-stat-label">Manga and works</div>
            <div className="stat-value">{d.works.toLocaleString()}</div>
            {added(d.worksAdded)}
          </div>
          <div className="ov-stat">
            <div className="ov-stat-label">Characters</div>
            <div className="stat-value">{d.characters.toLocaleString()}</div>
            {added(d.charactersAdded)}
          </div>
          <div className="ov-stat">
            <div className="ov-stat-label">Linked to TheTVDB</div>
            <div className="stat-value">{pct(d.animeLinkedToTheTVDB, d.anime)}</div>
            <div className="ov-stat-sub">
              {d.anime ? `${plural(d.anime - d.animeLinkedToTheTVDB, 'anime', 'anime')} unlinked` : 'no anime yet'}
            </div>
          </div>
        </div>
      )}
    </Panel>
  )
}

function SignupsChart({isAdmin, stats}: { isAdmin: boolean, stats: ReturnType<typeof useAccountStats> }) {
  const week = stats.data ? splitWeeks(stats.data) : null
  const max = week ? Math.max(1, ...week.days.map((d) => d.count)) : 1
  const day = (date: string) => parseISO(`${date}T00:00:00Z`)
  // Day names of the UTC dates, read in UTC.
  const label = (date: string, pattern: string) =>
    format(new Date(day(date).getTime() + day(date).getTimezoneOffset() * 60000), pattern)
  return (
    <Panel title="Sign-ups this week" titleId="ov-signups"
           actions={week ? <span className="num text-[13px] text-weeb-fg-muted">{week.thisWeek.toLocaleString()} total</span> : undefined}>
      {!isAdmin ? <AdminsOnly what="sign-ups"/> : stats.isLoading ? <Loader/> : stats.isError ? (
        <ErrorBanner message="Couldn't load sign-ups" detail={errorText(stats.error)} onRetry={() => stats.refetch()}/>
      ) : week && (
        <>
          <div className="ov-bars" role="img"
               aria-label={`Sign-ups per day: ${week.days.map((d) => `${label(d.date, 'EEE')} ${d.count}`).join(', ')} (today so far)`}>
            {week.days.map((d, i) => {
              const today = i === week.days.length - 1
              return (
                <div key={d.date} className={`ov-bar ${today ? 'is-today' : ''}`}
                     title={`${label(d.date, 'EEE d MMM')}: ${plural(d.count, 'sign-up')}${today ? ' so far' : ''}`}>
                  <span className="ov-bar-value">{d.count}</span>
                  <span className={`ov-bar-fill ${d.count === 0 ? 'is-zero' : today ? 'is-partial' : ''}`}
                        style={{height: d.count ? `${Math.max(4, (d.count / max) * 84)}px` : undefined}}/>
                  <span className="ov-bar-day">{today ? 'Today' : label(d.date, 'EEE')}</span>
                </div>
              )
            })}
          </div>
          <p className="ov-note mt-3">
            {week.thisWeek ? 'Days are UTC; today is still counting.' : 'No sign-ups in the last 7 days.'}
          </p>
        </>
      )}
    </Panel>
  )
}

function Activity({isAdmin}: { isAdmin: boolean }) {
  const log = useQuery({
    queryKey: ['admin-audit-log', 'latest'],
    queryFn: () => getAuditLog(8),
    enabled: isAdmin,
    refetchInterval: LIVE_INTERVAL,
    refetchIntervalInBackground: false,
    retry: retryUnlessDenied,
  })
  return (
    <Panel title="Admin activity" titleId="ov-activity" padded={false}
           actions={isAdmin ? <Link to="/audit" className="link text-[13px]">Audit log</Link> : undefined}>
      {!isAdmin ? <AdminsOnly what="admin activity"/> : log.isLoading ? <Loader/> : log.isError ? (
        <div className="p-4"><ErrorBanner message="Couldn't load admin activity" detail={errorText(log.error)} onRetry={() => log.refetch()}/></div>
      ) : !log.data?.length ? (
        <EmptyState icon={faClockRotateLeft} heading="No admin actions yet"
                    message="Role changes, disabled accounts and password resets made from Users appear here."/>
      ) : (
        <ol className="ov-activity" aria-labelledby="ov-activity">
          {log.data.map((entry) => {
            const target = targetName(entry)
            return (
              <li key={entry.id}>
                <time dateTime={entry.at} title={format(parseISO(entry.at), 'PPpp')}>{when(entry.at)}</time>
                <span>
                  <span className="ov-who">{actorName(entry)}</span>{' '}
                  <span className="ov-what">{describeAction(entry)}</span>{' '}
                  {target && entry.targetID && (
                    <Link className="ov-target" to={`/users/${encodeURIComponent(entry.targetID)}`}>{target}</Link>
                  )}
                </span>
              </li>
            )
          })}
        </ol>
      )}
    </Panel>
  )
}

// ---------------------------------------------------------------- the page

export default function Overview() {
  const session = useSession()
  const isAdmin = hasRole(session, ADMIN_ROLE) && !session?.expired
  const season = upcomingSeason()
  const runs = useScrapeRuns()
  const stats = useAccountStats(isAdmin)
  const runProps = {runs: runs.data, isLoading: runs.isLoading, error: runs.error}

  return (
    <div className="space-y-5">
      <PageHeader
        title="Overview"
        description={`${format(new Date(), 'EEEE d MMMM yyyy')} · ${season.label} starts ${startsIn(season)}`}
      />

      <section aria-label="Needs attention" className="ov-cards">
        <ScrapesCard {...runProps}/>
        <FailuresCard {...runProps}/>
        <BacklogCard season={season}/>
        <AccountsCard isAdmin={isAdmin} stats={stats}/>
      </section>

      {isAdmin ? (
        <div className="ov-columns">
          <div className="ov-stack">
            <RecentScrapes {...runProps} refetch={() => runs.refetch()}/>
            <Catalogue isAdmin/>
          </div>
          <div className="ov-stack">
            <SignupsChart isAdmin stats={stats}/>
            <Activity isAdmin/>
          </div>
        </div>
      ) : (
        // Accounts, the catalogue counts and the audit trail are admin-only;
        // the Accounts card already says so, so their panels are left out.
        <RecentScrapes {...runProps} refetch={() => runs.refetch()}/>
      )}
    </div>
  )
}
