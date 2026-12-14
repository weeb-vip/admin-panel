import {useEffect, useId} from 'react'
import {setUnsaved} from './unsaved'

// Asks before leaving a page with unsaved changes: closing or reloading the
// tab (beforeunload), and following a link inside the panel. The app uses
// BrowserRouter, which has no navigation blocker, so in-app links are caught
// at the document before React Router handles the click. The browser's back
// button is not caught. Navigation in code (the top bar's search) asks
// through confirmLeave, which sees the message registered here.
export default function useLeaveGuard(dirty: boolean, message: string) {
  const key = useId()
  useEffect(() => {
    if (!dirty) return
    setUnsaved(key, message)
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = message
      return message
    }
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null
      if (!a || (a.target && a.target !== '_self')) return
      const url = new URL(a.href, window.location.href)
      if (url.origin !== window.location.origin || url.pathname === window.location.pathname) return
      if (!window.confirm(message)) {
        e.preventDefault()
        e.stopPropagation()
      }
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    document.addEventListener('click', onClick, true)
    return () => {
      setUnsaved(key, null)
      window.removeEventListener('beforeunload', onBeforeUnload)
      document.removeEventListener('click', onClick, true)
    }
  }, [dirty, message, key])
}
