import React, {useEffect, useState} from 'react'
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome'
import {faUserShield} from '@fortawesome/free-solid-svg-icons'
import Button, {ButtonColor} from '../Button'
import {useLoggedInStore, useLoginModalStore} from '../../services/globalstore'
import {getSession, hasRole, Session} from '../../services/session'
import {ADMIN_ROLE} from '../../services/api/admin'

// The session from the stored token, re-read when the login state changes
// and when the tab regains focus (the token may have been refreshed since).
export function useSession(): Session | null {
  // @ts-ignore
  const loggedIn = useLoggedInStore((state) => state.isLoggedIn)
  const [, setTick] = useState(0)
  useEffect(() => {
    const bump = () => setTick((n) => n + 1)
    window.addEventListener('focus', bump)
    window.addEventListener('storage', bump)
    return () => {
      window.removeEventListener('focus', bump)
      window.removeEventListener('storage', bump)
    }
  }, [])
  // The token itself is the source of truth; loggedIn is subscribed to only
  // so that logging in or out re-renders.
  void loggedIn
  return getSession()
}

function GateCard({title, children}: { title: string, children: React.ReactNode }) {
  return (
    <div className="panel max-w-lg mx-auto mt-8 p-6">
      <div className="flex items-center gap-3 mb-3">
        <span className="adm-avatar" aria-hidden="true"><FontAwesomeIcon icon={faUserShield}/></span>
        <h2 className="panel-title">{title}</h2>
      </div>
      <div className="text-sm text-weeb-fg-secondary space-y-3 leading-relaxed">{children}</div>
    </div>
  )
}

export function SignInRequired({expired = false}: { expired?: boolean }) {
  // @ts-ignore
  const openLogin = useLoginModalStore((state) => state.openLogin)
  return (
    <GateCard title={expired ? 'Your session has expired' : 'Sign in to continue'}>
      <p>This page is for administrators. Sign in with an account that has the admin role.</p>
      <div>
        <Button color={ButtonColor.blue} showLabel label="Log in" onClick={() => openLogin()}/>
      </div>
    </GateCard>
  )
}

export function AdminRequired() {
  // @ts-ignore
  const openLogin = useLoginModalStore((state) => state.openLogin)
  const signInAgain = () => {
    localStorage.removeItem('authToken')
    localStorage.removeItem('refreshToken')
    // @ts-ignore
    useLoggedInStore.getState().logout()
    openLogin()
  }
  return (
    <GateCard title="This needs the admin role">
      <p>You're signed in, but your account doesn't have the <span className="chip chip--sm chip--mono">admin</span> role.</p>
      <p>
        An existing admin can grant it to you from the Users page. The change applies the next time you sign
        in, or when your session refreshes (within about 15 minutes).
      </p>
      <div>
        <Button color={ButtonColor.transparent} showLabel label="Sign in again" onClick={signInAgain}/>
      </div>
    </GateCard>
  )
}

// Shows its children only to signed-in admins. This is a convenience for the
// UI; the API checks the role on every request regardless.
export default function AdminGuard({children}: { children: React.ReactNode }) {
  const session = useSession()
  if (!session) return <SignInRequired/>
  if (!hasRole(session, ADMIN_ROLE)) {
    return session.expired ? <SignInRequired expired/> : <AdminRequired/>
  }
  return <>{children}</>
}
