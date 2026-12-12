import React, {useCallback, useEffect, useState} from 'react'
import {useLocation} from 'react-router-dom'
import Header from '../components/Header'
import Sidebar from '../components/Sidebar'

// The persistent frame: sidebar on the left, top bar over the page. At 800px
// and under the sidebar is a drawer opened from the bar's menu button.
export default function Shell({children}: { children: React.ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const location = useLocation()
  const close = useCallback(() => setMenuOpen(false), [])

  useEffect(() => {
    setMenuOpen(false)
  }, [location.pathname])

  return (
    <div className="adm-shell">
      <Sidebar open={menuOpen} onClose={close}/>
      <div className="adm-main">
        <Header menuOpen={menuOpen} onMenu={() => setMenuOpen(true)}/>
        <main id="main">{children}</main>
      </div>
    </div>
  )
}
