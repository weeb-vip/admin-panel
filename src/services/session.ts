// Reads the signed-in user's id and roles from the access token in
// localStorage. This is for showing the right UI only: the token is not
// verified here, and the server enforces every admin permission itself.

export interface Session {
  userId: string | null
  roles: string[]
  expired: boolean
}

function base64UrlDecode(input: string): string {
  const base64 = input.replace(/-/g, '+').replace(/_/g, '/')
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4)
  const binary = atob(padded)
  // atob gives one char per byte; decode the bytes as UTF-8.
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

export function decodeJwtPayload(token: string): Record<string, unknown> | null {
  const part = token.split('.')[1]
  if (!part) return null
  try {
    const payload = JSON.parse(base64UrlDecode(part))
    return payload && typeof payload === 'object' ? payload : null
  } catch {
    return null
  }
}

// The current session, or null when there is no readable token.
export function getSession(): Session | null {
  const token = localStorage.getItem('authToken')
  if (!token) return null
  const payload = decodeJwtPayload(token)
  if (!payload) return null
  const roles = Array.isArray(payload.roles)
    ? payload.roles.filter((r): r is string => typeof r === 'string').map((r) => r.toLowerCase())
    : []
  const exp = typeof payload.exp === 'number' ? payload.exp : null
  return {
    userId: typeof payload.sub === 'string' ? payload.sub : null,
    roles,
    expired: exp !== null && exp * 1000 < Date.now(),
  }
}

export const hasRole = (session: Session | null, role: string): boolean =>
  !!session && session.roles.includes(role)
