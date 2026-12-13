import {describe, expect, it} from 'vitest'
import {
  AdminAccount,
  AdminApiError,
  accountLabel,
  displayUsername,
  isProfileOnlyError,
  unwrapResponse,
} from './admin'

const account = (over: Partial<AdminAccount> = {}): AdminAccount => ({
  id: 'user_1',
  username: 'alice@example.com',
  email: 'alice@example.com',
  emailVerified: true,
  roles: [],
  disabled: false,
  createdAt: null,
  profile: {id: 'user_1', username: 'alice'},
  ...over,
})

describe('displayUsername', () => {
  it('is the user-service handle, not the auth login name', () => {
    expect(displayUsername(account())).toBe('alice')
  })

  it('is null without a profile, never the email', () => {
    expect(displayUsername(account({profile: null}))).toBeNull()
  })

  it('is null when the user has not picked one', () => {
    expect(displayUsername(account({profile: {id: 'user_1', username: ''}}))).toBeNull()
    expect(displayUsername(account({profile: {id: 'user_1', username: '   '}}))).toBeNull()
  })
})

describe('accountLabel', () => {
  it('prefers the handle', () => {
    expect(accountLabel(account())).toBe('alice')
  })

  it('falls back to the email, then the id', () => {
    expect(accountLabel(account({profile: null}))).toBe('alice@example.com')
    expect(accountLabel(account({profile: null, email: null}))).toBe('user_1')
  })
})

describe('isProfileOnlyError', () => {
  it('matches errors on a profile path', () => {
    expect(isProfileOnlyError({message: 'x', path: ['adminAccounts', 'items', 3, 'profile', 'username']})).toBe(true)
  })

  it('does not match other errors', () => {
    expect(isProfileOnlyError({message: 'x', path: ['adminAccounts']})).toBe(false)
    expect(isProfileOnlyError({message: 'x'})).toBe(false)
  })
})

describe('unwrapResponse', () => {
  it('returns data with no errors', () => {
    expect(unwrapResponse({data: {ok: 1}})).toEqual({ok: 1})
  })

  it('drops profile-only errors and keeps the rest of the page', () => {
    const data = {adminAccounts: {items: [account({profile: null})]}}
    expect(unwrapResponse({
      data,
      errors: [{message: 'Cannot return null', path: ['adminAccounts', 'items', 0, 'profile', 'username']}],
    })).toBe(data)
  })

  it('throws any other error with its code', () => {
    const run = () => unwrapResponse({
      data: {adminAccount: null},
      errors: [{message: 'Not allowed', path: ['adminAccount'], extensions: {code: 'FORBIDDEN'}}],
    })
    expect(run).toThrow(AdminApiError)
    expect(run).toThrow('Not allowed')
    try {
      run()
    } catch (err) {
      expect((err as AdminApiError).code).toBe('FORBIDDEN')
    }
  })

  it('throws when there is no data', () => {
    expect(() => unwrapResponse({data: null})).toThrow(AdminApiError)
  })
})
