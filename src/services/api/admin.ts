// Client for the auth subgraph's admin API (adminAccounts, adminGrantRole, ...),
// reached through the same GraphQL gateway as the rest of the panel.
//
// The types and documents here are written by hand rather than generated into
// src/gql: the admin fields are not on the live gateway yet, so codegen would
// not know them. Once they are deployed these can move to generated types.

import {ClientError, gql, GraphQLClient} from 'graphql-request'

// The only role the auth service knows today.
export const ADMIN_ROLE = 'admin'

export interface AdminAccount {
  id: string
  username: string
  email: string | null
  emailVerified: boolean
  roles: string[]
  disabled: boolean
  // RFC3339; null for accounts created before the column existed.
  createdAt: string | null
}

export interface AdminAccountPage {
  items: AdminAccount[]
  total: number
  page: number
  limit: number
}

const ACCOUNT_FIELDS = `
  id
  username
  email
  emailVerified
  roles
  disabled
  createdAt
`

const queryAdminAccounts = gql`
  query AdminAccounts($search: String, $page: Int!, $limit: Int!) {
    adminAccounts(search: $search, page: $page, limit: $limit) {
      items { ${ACCOUNT_FIELDS} }
      total
      page
      limit
    }
  }
`

const queryAdminAccount = gql`
  query AdminAccount($id: ID!) {
    adminAccount(id: $id) { ${ACCOUNT_FIELDS} }
  }
`

const mutationGrantRole = gql`
  mutation AdminGrantRole($userID: ID!, $role: String!) {
    adminGrantRole(userID: $userID, role: $role) { ${ACCOUNT_FIELDS} }
  }
`

const mutationRevokeRole = gql`
  mutation AdminRevokeRole($userID: ID!, $role: String!) {
    adminRevokeRole(userID: $userID, role: $role) { ${ACCOUNT_FIELDS} }
  }
`

const mutationSetDisabled = gql`
  mutation AdminSetDisabled($userID: ID!, $disabled: Boolean!) {
    adminSetDisabled(userID: $userID, disabled: $disabled) { ${ACCOUNT_FIELDS} }
  }
`

const mutationMarkEmailVerified = gql`
  mutation AdminMarkEmailVerified($userID: ID!) {
    adminMarkEmailVerified(userID: $userID) { ${ACCOUNT_FIELDS} }
  }
`

const mutationSendPasswordReset = gql`
  mutation AdminSendPasswordReset($userID: ID!) {
    adminSendPasswordReset(userID: $userID)
  }
`

// An error from the admin API, carrying the GraphQL extensions.code when the
// server sent one (UNAUTHORIZED, FORBIDDEN, SELF_LOCKOUT, ...).
export class AdminApiError extends Error {
  constructor(message: string, readonly code: string | null) {
    super(message)
  }
}

function toAdminError(err: unknown): AdminApiError {
  if (err instanceof ClientError) {
    const first = err.response.errors?.[0]
    const code = (first?.extensions?.code as string | undefined) ?? null
    if (first) {
      return new AdminApiError(first.message, code)
    }
    if (err.response.status === 401) {
      return new AdminApiError('Not signed in', 'UNAUTHORIZED')
    }
    if (err.response.status === 403) {
      return new AdminApiError('Not allowed', 'FORBIDDEN')
    }
    return new AdminApiError(`Request failed (${err.response.status})`, null)
  }
  return new AdminApiError(err instanceof Error ? err.message : String(err), null)
}

export const errorCode = (err: unknown): string | null =>
  err instanceof AdminApiError ? err.code : null

async function call<T>(document: string, variables?: Record<string, unknown>): Promise<T> {
  const token = localStorage.getItem('authToken')
  // @ts-ignore global.config is set in bootstrap.tsx
  const client = new GraphQLClient(global.config.graphql_host, {
    headers: token ? {Authorization: `Bearer ${token}`} : {},
  })
  try {
    return await client.request<T>(document, variables)
  } catch (err) {
    throw toAdminError(err)
  }
}

export const PAGE_SIZE = 25

export const listAccounts = async (search: string, page: number, limit = PAGE_SIZE): Promise<AdminAccountPage> =>
  (await call<{ adminAccounts: AdminAccountPage }>(queryAdminAccounts, {
    search: search.trim() || null,
    page,
    limit,
  })).adminAccounts

export const getAccount = async (id: string): Promise<AdminAccount | null> =>
  (await call<{ adminAccount: AdminAccount | null }>(queryAdminAccount, {id})).adminAccount

export const grantRole = async (userID: string, role: string): Promise<AdminAccount> =>
  (await call<{ adminGrantRole: AdminAccount }>(mutationGrantRole, {userID, role})).adminGrantRole

export const revokeRole = async (userID: string, role: string): Promise<AdminAccount> =>
  (await call<{ adminRevokeRole: AdminAccount }>(mutationRevokeRole, {userID, role})).adminRevokeRole

export const setDisabled = async (userID: string, disabled: boolean): Promise<AdminAccount> =>
  (await call<{ adminSetDisabled: AdminAccount }>(mutationSetDisabled, {userID, disabled})).adminSetDisabled

export const markEmailVerified = async (userID: string): Promise<AdminAccount> =>
  (await call<{ adminMarkEmailVerified: AdminAccount }>(mutationMarkEmailVerified, {userID})).adminMarkEmailVerified

export const sendPasswordReset = async (userID: string): Promise<boolean> =>
  (await call<{ adminSendPasswordReset: boolean }>(mutationSendPasswordReset, {userID})).adminSendPasswordReset

// ---- Overview: account stats, audit trail (auth) and catalogue counts
// (anime-api). All admin-only.

export interface DailyCount {
  date: string // UTC, YYYY-MM-DD
  count: number
}

export interface AccountStats {
  total: number
  unverified: number
  disabled: number
  admins: number
  // Oldest first, ending today (UTC), zero-filled.
  signupsPerDay: DailyCount[]
}

export interface AuditEntry {
  id: string
  at: string // RFC3339
  action: string
  actorID: string
  actorUsername: string | null
  targetID: string | null
  targetUsername: string | null
  detail: string // JSON object
}

export interface CatalogueStats {
  anime: number
  animeAdded: number
  animeLinkedToTheTVDB: number
  works: number
  worksAdded: number
  characters: number
  charactersAdded: number
}

const queryAccountStats = gql`
  query AdminAccountStats($days: Int!) {
    adminAccountStats(days: $days) {
      total
      unverified
      disabled
      admins
      signupsPerDay { date count }
    }
  }
`

const queryAuditLog = gql`
  query AdminAuditLog($limit: Int!, $before: String) {
    adminAuditLog(limit: $limit, before: $before) {
      id
      at
      action
      actorID
      actorUsername
      targetID
      targetUsername
      detail
    }
  }
`

const queryCatalogueStats = gql`
  query AdminCatalogueStats($days: Int) {
    adminCatalogueStats(days: $days) {
      anime
      animeAdded
      animeLinkedToTheTVDB
      works
      worksAdded
      characters
      charactersAdded
    }
  }
`

export const getAccountStats = async (days: number): Promise<AccountStats> =>
  (await call<{ adminAccountStats: AccountStats }>(queryAccountStats, {days})).adminAccountStats

export const getAuditLog = async (limit: number, before: string | null = null): Promise<AuditEntry[]> =>
  (await call<{ adminAuditLog: AuditEntry[] }>(queryAuditLog, {limit, before})).adminAuditLog

export const getCatalogueStats = async (days = 7): Promise<CatalogueStats> =>
  (await call<{ adminCatalogueStats: CatalogueStats }>(queryCatalogueStats, {days})).adminCatalogueStats

// Retry once, but never on a permission answer: it will not change.
export const retryUnlessDenied = (count: number, err: unknown): boolean =>
  !['UNAUTHORIZED', 'FORBIDDEN'].includes(errorCode(err) ?? '') && count < 1
