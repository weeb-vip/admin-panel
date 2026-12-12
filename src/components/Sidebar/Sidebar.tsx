import React, {useEffect, useRef} from 'react'
import {Link, NavLink} from 'react-router-dom'
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome'
import {
  faCalendarDays,
  faCloudArrowDown,
  faLink,
  faMagnifyingGlass,
  faUsers,
  faXmark,
  IconDefinition,
} from '@fortawesome/free-solid-svg-icons'

interface NavItem {
  to: string
  label: string
  icon: IconDefinition
  // Only "/" needs an exact match; everything else lights for its sub-routes
  // too (/users/:id keeps Users lit).
  end?: boolean
}

// Only routes that exist. There is no Overview: the panel has no dashboard data
// to put on one.
const GROUPS: { label: string, items: NavItem[] }[] = [
  {
    label: 'Catalogue',
    items: [
      {to: '/search', label: 'Anime search', icon: faMagnifyingGlass},
      {to: '/', label: 'Link to TheTVDB', icon: faLink, end: true},
      {to: '/seasonal', label: 'Seasonal linking', icon: faCalendarDays},
    ],
  },
  {
    label: 'Data pipeline',
    items: [
      {to: '/scrapes', label: 'Scrapes', icon: faCloudArrowDown},
    ],
  },
  {
    label: 'People',
    items: [
      {to: '/users', label: 'Users', icon: faUsers},
    ],
  },
]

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
            <div key={group.label} className="adm-nav-group">
              <div className="adm-nav-label">{group.label}</div>
              {group.items.map((item) => (
                <NavLink key={item.to} to={item.to} end={item.end} onClick={onClose}
                         className={({isActive}) => `adm-nav-item ${isActive ? 'active' : ''}`}>
                  <FontAwesomeIcon icon={item.icon} className="adm-nav-icon" fixedWidth/>
                  {item.label}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
      </aside>
    </>
  )
}
