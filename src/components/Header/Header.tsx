import React from 'react'
import {Link, useNavigate} from 'react-router-dom'
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome'
import {faBars, faRightFromBracket, faUser} from '@fortawesome/free-solid-svg-icons'
import GlobalSearch from '../GlobalSearch'
import {runningRuns, useScrapeRuns} from '../../services/live'
import {useLoggedInStore, useLoginModalStore} from '../../services/globalstore'
import {useSession} from '../AdminGuard'
import {ADMIN_ROLE} from '../../services/api/admin'
import {hasRole} from '../../services/session'

interface HeaderProps {
  menuOpen: boolean
  onMenu: () => void
}

// "Season FALL 2026 running" while a scrape runs, linking to Scrapes.
function RunningScrape() {
  const runs = useScrapeRuns()
  const running = runningRuns(runs.data)
  if (!running.length) return null
  const label = running.length === 1
    ? `${running[0].summary || running[0].name} running`
    : `${running.length} scrapes running`
  return (
    <Link to="/scrapes" className="adm-running" title={label}>
      <span className="chip-dot chip-dot--live" aria-hidden="true"/>
      <span className="adm-running-text">{label}</span>
    </Link>
  )
}

// The top bar: weeb-frontend's Header (.nav) recipe -- sticky, 60px, bar
// glass -- holding the global search, a running scrape and who is signed in.
function Header({menuOpen, onMenu}: HeaderProps) {
  // @ts-ignore
  const loggedIn = useLoggedInStore((state) => state.isLoggedIn)
  const session = useSession()
  const navigate = useNavigate()
  // @ts-ignore
  const openModalLogin = useLoginModalStore((state) => state.openLogin)
  // @ts-ignore
  const openModalRegister = useLoginModalStore((state) => state.openRegister)

  const logout = () => {
    localStorage.removeItem('authToken')
    localStorage.removeItem('refreshToken')
    // @ts-ignore
    useLoggedInStore.getState().logout()
    navigate('/')
  }

  const isAdmin = hasRole(session, ADMIN_ROLE)

  return (
    <header className="adm-topbar">
      <button type="button" className="btn btn-plain btn--icon adm-menu-btn" style={{width: 40, height: 40}}
              onClick={onMenu} aria-label="Open menu" aria-expanded={menuOpen} aria-controls="adm-sidebar">
        <FontAwesomeIcon icon={faBars} className="text-base"/>
      </button>

      <div className="adm-topbar-search" role="search">
        <GlobalSearch includeUsers={isAdmin}/>
      </div>

      <div className="adm-topbar-right">
        <RunningScrape/>
        {!loggedIn ? (
          <>
            <button type="button" className="btn btn-accent btn--sm" onClick={() => openModalLogin()}>
              Log in
            </button>
            <button type="button" className="btn btn-ghost btn--sm hidden min-[801px]:inline-flex"
                    onClick={() => openModalRegister()}>
              Register
            </button>
          </>
        ) : (
          <>
            <div className="adm-user" title={session?.userId ?? undefined}>
              <span className="adm-avatar" aria-hidden="true"><FontAwesomeIcon icon={faUser}/></span>
              <span className="adm-user-text">
                <span className="adm-user-name">{isAdmin ? 'Admin' : 'Signed in'}</span>
                {session?.userId && <span className="adm-user-sub">{session.userId}</span>}
              </span>
            </div>
            <button type="button" className="btn btn-ghost btn--xs" onClick={logout} aria-label="Log out">
              <FontAwesomeIcon icon={faRightFromBracket}/>
              <span className="hidden min-[801px]:inline">Log out</span>
            </button>
          </>
        )}
      </div>
    </header>
  )
}

export {Header as default}
