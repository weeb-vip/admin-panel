// Which pages have unsaved changes, for the navigation that does not go
// through a link (the top bar's search calls navigate()). A page registers
// a message while it is dirty (see useLeaveGuard); anything about to take
// the user elsewhere asks confirmLeave first.

const pages = new Map<string, string>()

export function setUnsaved(key: string, message: string | null) {
  if (message) pages.set(key, message)
  else pages.delete(key)
}

export function unsavedMessage(): string | null {
  for (const m of pages.values()) return m
  return null
}

// True when it is fine to leave: nothing unsaved, or the user said so.
export function confirmLeave(confirm: (message: string) => boolean = (m) => window.confirm(m)): boolean {
  const message = unsavedMessage()
  return !message || confirm(message)
}
