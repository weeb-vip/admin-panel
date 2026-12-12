import React, {useEffect, useRef, useState} from 'react'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import Button, {ButtonColor} from '../../components/Button'
import {useSession} from '../../components/AdminGuard'
import {useLoginModalStore} from '../../services/globalstore'
import {
  ADMIN_ROLE,
  AdminAccount,
  AdminAccountPage,
  errorCode,
  getAccount,
  grantRole,
  markEmailVerified,
  revokeRole,
  sendPasswordReset,
  setDisabled,
} from '../../services/api/admin'
import {formatCreated, RoleBadges, StatusBadge, VerifiedMark} from './UsersTable'

type Action = 'grant' | 'revoke' | 'disable' | 'enable' | 'verify' | 'reset'

// Actions that change privileges or lock someone out ask twice.
const CONFIRM: Partial<Record<Action, { prompt: string, label: string, color: ButtonColor }>> = {
  grant: {
    prompt: 'They will be able to manage every account here, including granting and revoking admin.',
    label: 'Confirm grant',
    color: ButtonColor.blue,
  },
  revoke: {
    prompt: 'They lose access to this panel the next time their session refreshes (within about 15 minutes).',
    label: 'Confirm revoke',
    color: ButtonColor.red,
  },
  disable: {
    prompt: 'They will not be able to sign in until the account is enabled again.',
    label: 'Confirm disable',
    color: ButtonColor.red,
  },
}

interface Feedback {
  tone: 'success' | 'error'
  text: string
  signIn?: boolean
}

function errorFeedback(err: unknown): Feedback {
  switch (errorCode(err)) {
    case 'SELF_LOCKOUT':
      return {tone: 'error', text: "You can't remove your own admin role or disable your own account."}
    case 'UNAUTHORIZED':
      return {tone: 'error', text: 'Your session has expired. Sign in again and retry.', signIn: true}
    case 'FORBIDDEN':
      return {tone: 'error', text: 'Your account no longer has the admin role, so this was refused.'}
    default:
      return {tone: 'error', text: `That didn't work: ${err instanceof Error ? err.message : String(err)}`}
  }
}

function successText(action: Action, account: AdminAccount | null): string {
  const who = account?.username ?? 'The user'
  switch (action) {
    case 'grant':
      return `${who} is now an admin. It applies when they next sign in or their session refreshes.`
    case 'revoke':
      return `Removed admin from ${who}. It applies when their session next refreshes.`
    case 'disable':
      return `${who} is disabled and can't sign in.`
    case 'enable':
      return `${who} is enabled again.`
    case 'verify':
      return `Marked ${account?.email ?? 'the email'} as verified.`
    case 'reset':
      return `Sent a password reset link to ${account?.email ?? 'their email'}.`
  }
}

interface Props {
  id: string
  onClose: () => void
}

export default function UserDetail({id, onClose}: Props) {
  const queryClient = useQueryClient()
  const session = useSession()
  // @ts-ignore
  const openLogin = useLoginModalStore((state) => state.openLogin)
  const [confirming, setConfirming] = useState<Action | null>(null)
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const closeRef = useRef<HTMLButtonElement>(null)

  const account = useQuery({
    queryKey: ['admin-account', id],
    queryFn: () => getAccount(id),
    // Show the row from the list straight away while the full record loads.
    placeholderData: () => {
      for (const [, page] of queryClient.getQueriesData<AdminAccountPage>(['admin-accounts'])) {
        const hit = page?.items.find((a) => a.id === id)
        if (hit) return hit
      }
      return undefined
    },
  })

  useEffect(() => {
    setConfirming(null)
    setFeedback(null)
    closeRef.current?.focus()
  }, [id])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const mutation = useMutation({
    mutationFn: async (action: Action): Promise<AdminAccount | null> => {
      switch (action) {
        case 'grant':
          return grantRole(id, ADMIN_ROLE)
        case 'revoke':
          return revokeRole(id, ADMIN_ROLE)
        case 'disable':
          return setDisabled(id, true)
        case 'enable':
          return setDisabled(id, false)
        case 'verify':
          return markEmailVerified(id)
        case 'reset':
          await sendPasswordReset(id)
          return null
      }
    },
    onMutate: () => setFeedback(null),
    onSuccess: (updated, action) => {
      if (updated) queryClient.setQueryData(['admin-account', id], updated)
      setFeedback({tone: 'success', text: successText(action, updated ?? account.data ?? null)})
    },
    onError: (err) => setFeedback(errorFeedback(err)),
    onSettled: () => {
      setConfirming(null)
      queryClient.invalidateQueries(['admin-accounts'])
      queryClient.invalidateQueries(['admin-account', id])
    },
  })

  const run = (action: Action) => {
    if (CONFIRM[action] && confirming !== action) {
      setFeedback(null)
      setConfirming(action)
      return
    }
    mutation.mutate(action)
  }

  const a = account.data
  const isSelf = !!a && !!session?.userId && session.userId === a.id
  const isAdmin = !!a && a.roles.includes(ADMIN_ROLE)
  const busy = mutation.isLoading ? mutation.variables : null

  const actionRow = (
    key: string,
    title: string,
    description: React.ReactNode,
    action: Action | null,
    label: string,
    color: ButtonColor,
  ) => {
    const confirm = action && confirming === action ? CONFIRM[action] : undefined
    return (
      <div key={key} className="py-3 border-b border-gray-100 last:border-b-0">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-sm font-medium text-gray-900">{title}</div>
            <div className="text-xs text-gray-500 mt-0.5">{description}</div>
          </div>
          {action && !confirm && (
            <Button color={color} showLabel label={busy === action ? 'Working…' : label}
                    disabled={mutation.isLoading} onClick={() => run(action)}
                    className={`shrink-0 whitespace-nowrap ${color === ButtonColor.transparent ? '!border-gray-300' : ''}`}/>
          )}
        </div>
        {confirm && action && (
          <div className={`mt-2 rounded-md border p-3 text-sm ${confirm.color === ButtonColor.red ? 'bg-red-50 border-red-200 text-red-900' : 'bg-blue-50 border-blue-200 text-blue-900'}`}
               role="group" aria-label={`Confirm: ${label}`}>
            <p>{confirm.prompt}</p>
            <div className="flex flex-wrap gap-2 mt-2">
              <Button color={confirm.color} showLabel label={busy === action ? 'Working…' : confirm.label}
                      disabled={mutation.isLoading} onClick={() => run(action)}/>
              <Button color={ButtonColor.transparent} showLabel label="Never mind" disabled={mutation.isLoading}
                      onClick={() => setConfirming(null)} className="!border-gray-300 bg-white"/>
            </div>
          </div>
        )}
      </div>
    )
  }

  const code = errorCode(account.error)

  return (
    <div className="fixed inset-0 z-20 flex justify-end">
      <div className="absolute inset-0 bg-black bg-opacity-25" onClick={onClose} aria-hidden="true"/>
      <aside role="dialog" aria-modal="true" aria-labelledby="user-detail-title"
             className="relative w-full max-w-md h-full bg-white shadow-xl overflow-y-auto">
        <div className="sticky top-0 bg-white flex items-center justify-between gap-3 px-5 py-4 border-b border-gray-200">
          <div className="min-w-0">
            <h2 id="user-detail-title" className="text-lg font-semibold truncate">
              {a?.username ?? 'Account'}
              {isSelf && <span className="ml-2 align-middle text-xs font-medium text-gray-500">(you)</span>}
            </h2>
            {a && <div className="text-xs text-gray-500 font-mono truncate" title={a.id}>{a.id}</div>}
          </div>
          <button ref={closeRef} onClick={onClose} aria-label="Close"
                  className="shrink-0 w-8 h-8 rounded-full text-gray-500 hover:bg-gray-100 hover:text-gray-800 text-xl leading-none">
            ×
          </button>
        </div>

        <div className="px-5 py-4 space-y-5">
          {account.isLoading && <p className="text-sm text-gray-500">Loading…</p>}
          {account.isError && !a && (
            <p className="rounded-md bg-red-50 border border-red-200 p-3 text-sm text-red-800">
              {code === 'UNAUTHORIZED' ? 'Your session has expired. Sign in again.'
                : code === 'FORBIDDEN' ? 'This needs the admin role.'
                  : `Could not load this account: ${(account.error as Error).message}`}
            </p>
          )}
          {account.isSuccess && !a && (
            <p className="text-sm text-gray-500">No account with this id.</p>
          )}

          {a && (
            <>
              <dl className="grid grid-cols-[8rem_1fr] gap-x-3 gap-y-2 text-sm">
                <dt className="text-gray-500">Email</dt>
                <dd className="text-gray-900 break-all">{a.email ?? <span className="text-gray-400">None</span>}</dd>
                <dt className="text-gray-500">Email status</dt>
                <dd><VerifiedMark account={a}/></dd>
                <dt className="text-gray-500">Roles</dt>
                <dd><RoleBadges roles={a.roles}/></dd>
                <dt className="text-gray-500">Status</dt>
                <dd><StatusBadge disabled={a.disabled}/></dd>
                <dt className="text-gray-500">Created</dt>
                <dd className="text-gray-900">{formatCreated(a.createdAt, true)}</dd>
              </dl>

              {feedback && (
                <div role="status"
                     className={`rounded-md border p-3 text-sm ${feedback.tone === 'success' ? 'bg-green-50 border-green-200 text-green-900' : 'bg-red-50 border-red-200 text-red-800'}`}>
                  {feedback.text}
                  {feedback.signIn && (
                    <button className="ml-2 underline" onClick={() => openLogin()}>Log in</button>
                  )}
                </div>
              )}

              <section aria-labelledby="user-actions-title">
                <h3 id="user-actions-title" className="text-sm font-semibold text-gray-900 mb-1">Actions</h3>
                {isSelf && (
                  <p className="text-xs text-gray-500 mb-1">
                    This is your account. Removing your own admin role or disabling yourself isn't offered, so
                    you can't lock yourself out.
                  </p>
                )}
                <div className="border border-gray-200 rounded-lg px-4">
                  {isAdmin
                    ? actionRow('admin', 'Admin role', isSelf
                        ? 'You have the admin role.'
                        : 'Can use this panel and manage accounts.',
                      isSelf ? null : 'revoke', 'Revoke admin', ButtonColor.red)
                    : actionRow('admin', 'Admin role', 'Not an admin.', 'grant', 'Grant admin', ButtonColor.blue)}

                  {a.disabled
                    ? actionRow('disabled', 'Account', 'Disabled: cannot sign in.', 'enable', 'Enable', ButtonColor.green)
                    : actionRow('disabled', 'Account', isSelf ? 'Active.' : 'Active: can sign in.',
                      isSelf ? null : 'disable', 'Disable', ButtonColor.red)}

                  {a.email && !a.emailVerified && actionRow('verify', 'Email', 'Not verified yet.', 'verify',
                    'Mark verified', ButtonColor.transparent)}

                  {actionRow('reset', 'Password', a.email
                      ? <>Emails a reset link to <span className="break-words">{a.email}</span>.</>
                      : 'No email on this account, so a reset link cannot be sent.',
                    a.email ? 'reset' : null, 'Send reset email', ButtonColor.transparent)}
                </div>
              </section>
            </>
          )}
        </div>
      </aside>
    </div>
  )
}
