import {AuditEntry} from './api/admin'

// How an audit entry reads in a sentence: "<actor> <verb> <target>".
export function describeAction(entry: AuditEntry): string {
  let detail: Record<string, string> = {}
  try {
    detail = JSON.parse(entry.detail || '{}') ?? {}
  } catch {
    detail = {}
  }
  const role = detail.role || 'a role'
  switch (entry.action) {
    case 'grant_role':
      return `granted ${role} to`
    case 'revoke_role':
      return `removed ${role} from`
    case 'disable_account':
      return 'disabled'
    case 'enable_account':
      return 're-enabled'
    case 'mark_email_verified':
      return 'marked as verified'
    case 'send_password_reset':
      return 'sent a password reset link to'
    default:
      return entry.action.replace(/_/g, ' ')
  }
}

export const actorName = (entry: AuditEntry): string => entry.actorUsername ?? entry.actorID
export const targetName = (entry: AuditEntry): string | null =>
  entry.targetID ? entry.targetUsername ?? entry.targetID : null
