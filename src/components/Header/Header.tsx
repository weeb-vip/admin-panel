import React from 'react'
import {useNavigate} from 'react-router-dom'
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome'
import {faBars, faRightFromBracket, faUser} from '@fortawesome/free-solid-svg-icons'
import Autocomplete from '../Autocomplete'
import {useLoggedInStore, useLoginModalStore} from '../../services/globalstore'
import {useSession} from '../AdminGuard'
import {ADMIN_ROLE} from '../../services/api/admin'
import {hasRole} from '../../services/session'

interface HeaderProps {
  menuOpen: boolean
  onMenu: () => void
}

// The top bar: weeb-frontend's Header (.nav) recipe -- sticky, 60px, bar
// glass -- holding the anime search and who is signed in.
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
        <Autocomplete
          placeholder="Search anime"
          selectedFunction={(item) => navigate(`/show/${item.id ? encodeURIComponent(item.id) : ''}`)}
        />
      </div>

      <div className="adm-topbar-right">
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
