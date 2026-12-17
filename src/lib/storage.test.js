// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { storage, localChanges } from './storage.js'
import { empty, add } from './changes.js'

afterEach(() => { vi.restoreAllMocks(); localStorage.clear(); sessionStorage.clear() })
const repo = 'me/notes'
const a = add(empty(), {}, 'a.md', 'first')
const b = add(empty(), {}, 'b.md', 'second')

it('expires only credentials and keeps unsynced work across repositories', () => {
  storage.setToken('example')
  storage.setUser({ login: 'me' })
  localChanges.set(repo, a)
  localChanges.set('me/other', b)
  storage.expireToken()
  expect(storage.getToken()).toBeNull()
  expect(storage.getUser().login).toBe('me')
  expect(localChanges.get(repo)).toEqual(a)
  expect(localChanges.others(repo)).toEqual([['me/other', b]])
  storage.clearSession()
  expect(localChanges.others()).toEqual([])
})

it('preserves independent edits from two stale tabs, including when one syncs', () => {
  localChanges.set(repo, a, empty())
  localChanges.set(repo, b, empty())
  expect(localChanges.get(repo).edits).toEqual({ 'a.md': 'first', 'b.md': 'second' })
  localChanges.set(repo, empty(), a)
  expect(localChanges.get(repo)).toEqual(b)
})

it('rolls back a partial quota failure and retries migration of legacy changes', () => {
  localStorage.setItem('folio_changes_' + repo, JSON.stringify(a))
  const next = add(a, {}, 'b.md', 'second')
  const write = Storage.prototype.setItem
  const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (key, value) {
    if (key.endsWith(':b.md')) throw new Error('full')
    write.call(this, key, value)
  })
  expect(localChanges.set(repo, next)).toBe(false)
  expect(localChanges.get(repo)).toEqual(a)
  spy.mockRestore()
  expect(localChanges.set(repo, next)).toBe(true)
  expect(localChanges.get(repo)).toEqual(next)
  expect(localStorage.getItem('folio_changes_' + repo)).toBeNull()
})
