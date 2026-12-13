import React from 'react'
import {format} from 'date-fns'
import {accountLabel, AdminAccount, displayUsername} from '../../services/api/admin'
import Chip from '../../components/Chip'

export function formatCreated(createdAt: string | null, long = false): string {
  if (!createdAt) return '—'
  const d = new Date(createdAt)
  if (isNaN(d.getTime())) return '—'
  return format(d, long ? 'd MMM yyyy, HH:mm' : 'd MMM yyyy')
}

export function RoleBadges({roles}: { roles: string[] }) {
  if (roles.length === 0) return <span className="text-weeb-fg-muted">—</span>
  return (
    <span className="flex flex-wrap gap-1">
      {roles.map((role) => (
        <Chip key={role} size="sm" mono tone={role === 'admin' ? 'accent' : 'neutral'}>{role}</Chip>
      ))}
    </span>
  )
}

export function StatusBadge({disabled}: { disabled: boolean }) {
  return disabled
    ? <Chip size="sm" tone="red" dot>disabled</Chip>
    : <Chip size="sm" tone="green" dot>active</Chip>
}

export function VerifiedMark({account}: { account: AdminAccount }) {
  if (!account.email) return <span className="text-weeb-fg-muted">—</span>
  return account.emailVerified
    ? <span className="text-weeb-green">Verified</span>
    : <span className="text-weeb-amber">Unverified</span>
}

interface Props {
  accounts: AdminAccount[]
  selectedId: string | null
  onSelect: (id: string) => void
}

// The handle from user-service, or a dash: never the email, which has its own
// column.
export function UsernameText({account}: { account: AdminAccount }) {
  const name = displayUsername(account)
  return name ? <>{name}</> : <span className="text-weeb-fg-muted" title="No username set">—</span>
}

export default function UsersTable({accounts, selectedId, onSelect}: Props) {
  return (
    <table className="data-table">
      <thead>
      <tr>
        <th scope="col">Username</th>
        <th scope="col" className="hidden sm:table-cell">Email</th>
        <th scope="col" className="hidden md:table-cell">Email status</th>
        <th scope="col" className="hidden sm:table-cell">Roles</th>
        <th scope="col" className="hidden sm:table-cell">Status</th>
        <th scope="col" className="hidden md:table-cell">Created</th>
      </tr>
      </thead>
      <tbody>
      {accounts.map((a) => (
        <tr key={a.id}
            className={`is-clickable ${selectedId === a.id ? 'is-selected' : ''} ${a.disabled ? 'text-weeb-fg-muted' : ''}`}
            onClick={() => onSelect(a.id)}>
          <td>
            {/* A real button so rows are reachable and openable from the keyboard. */}
            <button className="link text-left block max-w-[16rem] [overflow-wrap:anywhere]"
                    onClick={(e) => {
                      e.stopPropagation()
                      onSelect(a.id)
                    }}
                    aria-label={`Open ${accountLabel(a)}`}>
              <UsernameText account={a}/>
            </button>
            {/* On narrow screens the other columns fold in under the name. */}
            <div className="sm:hidden space-y-1 mt-0.5">
              {a.email && <div className="text-xs text-weeb-fg-muted [overflow-wrap:anywhere]">{a.email}</div>}
              <div className="flex flex-wrap gap-1">
                <StatusBadge disabled={a.disabled}/>
                {a.roles.length > 0 && <RoleBadges roles={a.roles}/>}
              </div>
            </div>
          </td>
          <td className="text-weeb-fg-secondary whitespace-nowrap hidden sm:table-cell">{a.email ?? <span className="text-weeb-fg-muted">—</span>}</td>
          <td className="whitespace-nowrap hidden md:table-cell"><VerifiedMark account={a}/></td>
          <td className="hidden sm:table-cell"><RoleBadges roles={a.roles}/></td>
          <td className="hidden sm:table-cell"><StatusBadge disabled={a.disabled}/></td>
          <td className="num whitespace-nowrap text-weeb-fg-secondary hidden md:table-cell"
              title={a.createdAt ? new Date(a.createdAt).toLocaleString() : undefined}>
            {formatCreated(a.createdAt)}
          </td>
        </tr>
      ))}
      </tbody>
    </table>
  )
}
