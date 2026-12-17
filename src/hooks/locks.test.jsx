// @vitest-environment jsdom
import { renderHook } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { useArchive } from './useArchive.js'
import { useLocks } from './useLocks.js'
import { useUploads } from './useUploads.js'
import { empty } from '../lib/changes.js'

vi.mock('../lib/cache.js', () => ({ cache: { storeUpload: vi.fn(), getBlob: async () => 'data' } }))

it('defers cleanup until lock settings load and preserves a day containing a locked file', () => {
  const path = '.archive/2000-01-01/a.md'
  const update = vi.fn()
  const props = { repo: { remote: {} }, virtual: { [path]: {} }, update }
  const hook = renderHook(locks => useArchive({ ...props, locks }), { initialProps: { canEdit: false } })
  expect(update).not.toHaveBeenCalled()
  hook.rerender({ canEdit: true, isLocked: p => p === path })
  expect(update).not.toHaveBeenCalled()
})

it('rechecks locks when the upload finishes, including a lock added after the dialog opened', async () => {
  const path = 'a.md'
  const repo = { remoteFiles: () => ({ [path]: { sha: 'a' } }), update: fn => fn(empty()) }
  const config = { read: () => ({ ready: true }), readIn: () => JSON.stringify({ paths: [path] }) }
  const { result } = renderHook(() => useUploads(repo, {}, useLocks(config)))
  await expect(result.current.storeFile({ arrayBuffer: async () => new ArrayBuffer(1) }, path, true)).rejects.toThrow('Locked')
})
