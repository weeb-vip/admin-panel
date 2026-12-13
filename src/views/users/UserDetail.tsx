import React, {useEffect, useRef, useState} from 'react'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import Button, {ButtonColor} from '../../components/Button'
import {useSession} from '../../components/AdminGuard'
import {useLoginModalStore} from '../../services/globalstore'
import {
  accountLabel,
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
import {formatCreated, RoleBadges, StatusBadge, UsernameText, VerifiedMark} from './UsersTable'
import ErrorBanner from '../../components/ErrorBanner'
import Loader from '../../components/Loader'
import SectionHeader from '../../components/SectionHeader'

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
  const who = account ? accountLabel(account) : 'The user'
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
      <div key={key} className="py-3.5 border-b border-weeb-border last:border-b-0">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-sm font-semibold text-weeb-fg">{title}</div>
            <div className="text-xs text-weeb-fg-muted mt-0.5 leading-relaxed">{description}</div>
          </div>
          {action && !confirm && (
            <Button color={color} showLabel label={busy === action ? 'Working…' : label} size="xs"
                    disabled={mutation.isLoading} onClick={() => run(action)}
                    className="shrink-0"/>
          )}
        </div>
        {confirm && action && (
          <ErrorBanner className="mt-3" role="group" ariaLabel={`Confirm: ${label}`} showIcon={false}
                       severity={confirm.color === ButtonColor.red ? 'error' : 'info'}
                       message={<span className="font-normal text-weeb-fg">{confirm.prompt}</span>}>
            <div className="flex flex-wrap gap-2">
              <Button color={confirm.color} showLabel label={busy === action ? 'Working…' : confirm.label} size="xs"
                      disabled={mutation.isLoading} onClick={() => run(action)}/>
              <Button color={ButtonColor.transparent} showLabel label="Never mind" disabled={mutation.isLoading}
                      size="xs" onClick={() => setConfirming(null)}/>
            </div>
          </ErrorBanner>
        )}
      </div>
    )
  }

  const code = errorCode(account.error)

  return (
    <div className="fixed inset-0 flex justify-end" style={{zIndex: 'var(--weeb-z-modal)'}}>
      <div className="weeb-overlay-backdrop" onClick={onClose} aria-hidden="true"/>
      <aside role="dialog" aria-modal="true" aria-labelledby="user-detail-title" className="sheet">
        <div className="sheet-head">
          <div className="flex items-center gap-3 min-w-0">
            <span className="adm-avatar" aria-hidden="true">
              {a ? accountLabel(a).slice(0, 1).toUpperCase() : ''}
            </span>
            <div className="min-w-0">
              <h2 id="user-detail-title" className="text-[15px] font-semibold leading-snug truncate">
                {a ? accountLabel(a) : 'Account'}
                {isSelf && <span className="ml-2 align-middle text-xs font-medium text-weeb-fg-muted">(you)</span>}
              </h2>
              {a && <div className="num !text-[11px] text-weeb-fg-muted truncate" title={a.id}>{a.id}</div>}
            </div>
          </div>
          <button ref={closeRef} onClick={onClose} aria-label="Close" className="weeb-modal-close !static shrink-0">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                 strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18"/>
              <line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>

        <div className="px-5 py-5 space-y-6">
          {account.isLoading && <Loader/>}
          {account.isError && !a && (
            <ErrorBanner message={code === 'UNAUTHORIZED' ? 'Your session has expired. Sign in again.'
                : code === 'FORBIDDEN' ? 'This needs the admin role.'
                  : `Could not load this account: ${(account.error as Error).message}`}/>
          )}
          {account.isSuccess && !a && (
            <p className="text-sm text-weeb-fg-muted">No account with this id.</p>
          )}

          {a && (
            <>
              <dl className="dl">
                <dt>Username</dt>
                <dd className="break-all"><UsernameText account={a}/></dd>
                <dt>Email</dt>
                <dd className="break-all">{a.email ?? <span className="text-weeb-fg-muted">None</span>}</dd>
                <dt>Email status</dt>
                <dd><VerifiedMark account={a}/></dd>
                <dt>Roles</dt>
                <dd><RoleBadges roles={a.roles}/></dd>
                <dt>Status</dt>
                <dd><StatusBadge disabled={a.disabled}/></dd>
                <dt>Created</dt>
                <dd className="num !text-[13px]">{formatCreated(a.createdAt, true)}</dd>
              </dl>

              {feedback && (
                <ErrorBanner role="status" severity={feedback.tone === 'success' ? 'success' : 'error'}
                             message={<>
                               {feedback.text}
                               {feedback.signIn && (
                                 <button className="ml-2 underline font-semibold" onClick={() => openLogin()}>Log in</button>
                               )}
                             </>}/>
              )}

              <section aria-labelledby="user-actions-title">
                <SectionHeader title="Actions" eyebrow as="h3" id="user-actions-title"/>
                {isSelf && (
                  <p className="text-xs text-weeb-fg-muted mb-2 leading-relaxed">
                    This is your account. Removing your own admin role or disabling yourself isn't offered, so
                    you can't lock yourself out.
                  </p>
                )}
                <div className="inset px-4">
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
