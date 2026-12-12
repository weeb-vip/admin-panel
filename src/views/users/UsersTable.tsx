import React from 'react'
import {format} from 'date-fns'
import {AdminAccount} from '../../services/api/admin'

export function formatCreated(createdAt: string | null, long = false): string {
  if (!createdAt) return '—'
  const d = new Date(createdAt)
  if (isNaN(d.getTime())) return '—'
  return format(d, long ? 'd MMM yyyy, HH:mm' : 'd MMM yyyy')
}

export function RoleBadges({roles}: { roles: string[] }) {
  if (roles.length === 0) return <span className="text-gray-400">—</span>
  return (
    <span className="flex flex-wrap gap-1">
      {roles.map((role) => (
        <span key={role}
              className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${role === 'admin' ? 'bg-purple-100 text-purple-800' : 'bg-gray-100 text-gray-700'}`}>
          {role}
        </span>
      ))}
    </span>
  )
}

export function StatusBadge({disabled}: { disabled: boolean }) {
  return disabled
    ? <span className="inline-block px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800">disabled</span>
    : <span className="inline-block px-2 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">active</span>
}

export function VerifiedMark({account}: { account: AdminAccount }) {
  if (!account.email) return <span className="text-gray-400">—</span>
  return account.emailVerified
    ? <span className="text-green-700">Verified</span>
    : <span className="text-amber-700">Unverified</span>
}

interface Props {
  accounts: AdminAccount[]
  selectedId: string | null
  onSelect: (id: string) => void
}

export default function UsersTable({accounts, selectedId, onSelect}: Props) {
  return (
    <table className="w-full text-sm">
      <thead>
      <tr className="text-left text-xs text-gray-500 border-b border-gray-200">
        <th scope="col" className="py-2 px-4 font-medium">Username</th>
        <th scope="col" className="py-2 pr-3 font-medium hidden sm:table-cell">Email</th>
        <th scope="col" className="py-2 pr-3 font-medium hidden md:table-cell">Email status</th>
        <th scope="col" className="py-2 pr-3 font-medium hidden sm:table-cell">Roles</th>
        <th scope="col" className="py-2 pr-3 font-medium hidden sm:table-cell">Status</th>
        <th scope="col" className="py-2 pr-4 font-medium hidden md:table-cell">Created</th>
      </tr>
      </thead>
      <tbody>
      {accounts.map((a) => (
        <tr key={a.id}
            className={`border-b border-gray-100 last:border-b-0 cursor-pointer ${selectedId === a.id ? 'bg-blue-50' : 'hover:bg-gray-50'} ${a.disabled ? 'text-gray-500' : ''}`}
            onClick={() => onSelect(a.id)}>
          <td className="py-2 px-4">
            {/* A real button so rows are reachable and openable from the keyboard. */}
            <button className="font-medium text-blue-600 hover:text-blue-800 text-left block max-w-[16rem] [overflow-wrap:anywhere]"
                    onClick={(e) => {
                      e.stopPropagation()
                      onSelect(a.id)
                    }}
                    aria-label={`Open ${a.username}`}>
              {a.username}
            </button>
            {/* On narrow screens the other columns fold in under the name. */}
            <div className="sm:hidden space-y-1 mt-0.5">
              {a.email && <div className="text-xs text-gray-500 [overflow-wrap:anywhere]">{a.email}</div>}
              <div className="flex flex-wrap gap-1">
                <StatusBadge disabled={a.disabled}/>
                {a.roles.length > 0 && <RoleBadges roles={a.roles}/>}
              </div>
            </div>
          </td>
          <td className="py-2 pr-3 text-gray-700 whitespace-nowrap hidden sm:table-cell">{a.email ?? <span className="text-gray-400">—</span>}</td>
          <td className="py-2 pr-3 whitespace-nowrap hidden md:table-cell"><VerifiedMark account={a}/></td>
          <td className="py-2 pr-3 hidden sm:table-cell"><RoleBadges roles={a.roles}/></td>
          <td className="py-2 pr-3 hidden sm:table-cell"><StatusBadge disabled={a.disabled}/></td>
          <td className="py-2 pr-4 whitespace-nowrap text-gray-700 hidden md:table-cell"
              title={a.createdAt ? new Date(a.createdAt).toLocaleString() : undefined}>
            {formatCreated(a.createdAt)}
          </td>
        </tr>
      ))}
      </tbody>
    </table>
  )
}
