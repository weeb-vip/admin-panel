import React, {useEffect, useRef} from 'react'
import {Link, NavLink} from 'react-router-dom'
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome'
import {
  faCalendarDays,
  faClockRotateLeft,
  faCloudArrowDown,
  faGaugeHigh,
  faLink,
  faMagnifyingGlass,
  faRankingStar,
  faTags,
  faUsers,
  faXmark,
  IconDefinition,
} from '@fortawesome/free-solid-svg-icons'
import {runningRuns, useScrapeRuns, useSeasonBacklog} from '../../services/live'
import {upcomingSeason} from '../../services/season'

interface NavItem {
  to: string
  label: string
  icon: IconDefinition
  // Only "/" needs an exact match; everything else lights for its sub-routes
  // too (/users/:id keeps Users lit).
  end?: boolean
  badge?: 'scrapes' | 'seasonal'
}

// Only routes that exist.
const GROUPS: { label: string | null, items: NavItem[] }[] = [
  {
    label: null,
    items: [
      {to: '/', label: 'Overview', icon: faGaugeHigh, end: true},
    ],
  },
  {
    label: 'Catalogue',
    items: [
      {to: '/search', label: 'Anime search', icon: faMagnifyingGlass},
      {to: '/link', label: 'Link to TheTVDB', icon: faLink},
      {to: '/seasonal', label: 'Seasonal linking', icon: faCalendarDays, badge: 'seasonal'},
      {to: '/tags', label: 'Tags', icon: faTags},
    ],
  },
  {
    label: 'Data pipeline',
    items: [
      {to: '/scrapes', label: 'Scrapes', icon: faCloudArrowDown, badge: 'scrapes'},
      {to: '/field-priority', label: 'Field priority', icon: faRankingStar},
    ],
  },
  {
    label: 'People',
    items: [
      {to: '/users', label: 'Users', icon: faUsers},
      {to: '/audit', label: 'Audit log', icon: faClockRotateLeft},
    ],
  },
]

// "1 running" beside Scrapes while a run is active.
function ScrapesBadge() {
  const runs = useScrapeRuns()
  const running = runningRuns(runs.data).length
  if (!running) return null
  return (
    <span className="adm-nav-badge adm-nav-badge--live">
      <span className="chip-dot chip-dot--live" aria-hidden="true"/>
      {running} running
    </span>
  )
}

// The upcoming season's unlinked count beside Seasonal linking.
function SeasonalBadge() {
  const season = upcomingSeason()
  const backlog = useSeasonBacklog(season)
  const unlinked = backlog.data?.unlinked ?? 0
  if (!unlinked) return null
  return (
    <span className="adm-nav-badge adm-nav-badge--count" title={`${unlinked} ${season.label} anime not linked to TheTVDB`}>
      <span className="sr-only">, {season.label}: </span>{unlinked.toLocaleString()}<span className="sr-only"> unlinked</span>
    </span>
  )
}

const BADGES = {scrapes: ScrapesBadge, seasonal: SeasonalBadge}

interface SidebarProps {
  // Only meaningful at 800px and under, where the sidebar is a drawer.
  open: boolean
  onClose: () => void
}

export default function Sidebar({open, onClose}: SidebarProps) {
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  return (
    <>
      {open && <div className="weeb-overlay-backdrop adm-drawer-backdrop" onClick={onClose} aria-hidden="true"/>}
      <aside id="adm-sidebar" className={`adm-sidebar ${open ? 'open' : ''}`} aria-label="Admin sections">
        <div className="adm-brand">
          <Link to="/" className="flex items-center gap-2.5 text-inherit no-underline" onClick={onClose}>
            <img src="https://cdn.weeb.vip/images/logo6-rev-sm_sm.png" alt="" width={32} height={32}
                 className="adm-brand-img"/>
            <span className="adm-brand-text">weeb.vip</span>
          </Link>
          <span className="chip chip--sm">admin</span>
          <button ref={closeRef} type="button" className="btn btn-plain btn--icon adm-drawer-close"
                  onClick={onClose} aria-label="Close menu">
            <FontAwesomeIcon icon={faXmark} className="text-base"/>
          </button>
        </div>
        <nav className="adm-nav">
          {GROUPS.map((group) => (
            <div key={group.label ?? 'top'} className="adm-nav-group">
              {group.label && <div className="adm-nav-label">{group.label}</div>}
              {group.items.map((item) => {
                const Badge = item.badge ? BADGES[item.badge] : null
                return (
                  <NavLink key={item.to} to={item.to} end={item.end} onClick={onClose}
                           className={({isActive}) => `adm-nav-item ${isActive ? 'active' : ''}`}>
                    <FontAwesomeIcon icon={item.icon} className="adm-nav-icon" fixedWidth/>
                    <span className="min-w-0 truncate">{item.label}</span>
                    {Badge && <Badge/>}
                  </NavLink>
                )
              })}
            </div>
          ))}
        </nav>
      </aside>
    </>
  )
}
