// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { getUser } from '../lib/github.js'
import { storage, localChanges } from '../lib/storage.js'
import { empty, add } from '../lib/changes.js'
import { useAuth } from './useAuth.js'

vi.mock('../lib/github.js', () => ({
  init: vi.fn(), setRepo: vi.fn(), getUser: vi.fn(), isAuthError: e => e.status === 401,
}))

it('preserves pending work on expiration and reconnects only its owner', async () => {
  storage.setToken('expired')
  storage.setUser({ login: 'owner', id: 1 })
  storage.setRepo('owner/notes')
  const work = add(empty(), {}, 'draft.md', 'local')
  localChanges.set('owner/notes', work)
  getUser.mockRejectedValueOnce({ status: 401 })
  const hook = renderHook(() => useAuth())
  await waitFor(() => expect(storage.getToken()).toBeNull())
  expect(hook.result.current.user).toBeNull()
  getUser.mockResolvedValueOnce({ login: 'other', id: 2 })
  await expect(hook.result.current.authenticate('other')).rejects.toMatchObject({ account: 'owner' })
  getUser.mockResolvedValueOnce({ login: 'owner', id: 1 })
  await act(() => hook.result.current.authenticate('new'))
  expect(hook.result.current.repo).toBe('owner/notes')
  expect(localChanges.get('owner/notes')).toEqual(work)
  hook.unmount()
  storage.clearSession()
})
