// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useAutoSync, PULL_EVERY_MS, PUSH_AFTER_MS } from './useAutoSync.js'

describe('useAutoSync', () => {
  it('syncs changes made offline once back online, and keeps checking whether it is', async () => {
    vi.useFakeTimers()
    const base = { remote: {}, online: true, syncing: false, syncError: null, changes: {}, changeCount: 0,
      sync: vi.fn(async () => true), checkRemote: vi.fn(async () => false), pullChanges: vi.fn(async () => true) }
    const { rerender } = renderHook(repo => useAutoSync(repo, 'me/notes', 0, () => {}), { initialProps: base })
    expect(base.sync).toHaveBeenCalledTimes(1) // on opening
    rerender({ ...base, online: false })
    rerender({ ...base, online: false, changes: { a: 1 }, changeCount: 1 })
    await act(() => vi.advanceTimersByTimeAsync(PULL_EVERY_MS))
    expect(base.checkRemote).toHaveBeenCalled()
    expect(base.sync).toHaveBeenCalledTimes(1)
    rerender({ ...base, changes: { a: 1 }, changeCount: 1 })
    expect(base.sync).toHaveBeenCalledTimes(2)
    vi.useRealTimers()
  })

  it('tries changes again after a failed sync\'s pause', async () => {
    vi.useFakeTimers()
    const base = { remote: {}, online: true, syncing: false, syncError: null, changes: {}, changeCount: 0,
      sync: vi.fn(async () => true), checkRemote: vi.fn(async () => false), pullChanges: vi.fn(async () => true) }
    const { rerender } = renderHook(repo => useAutoSync(repo, 'me/notes', 0, () => {}), { initialProps: base })
    const changed = { ...base, changes: { a: 1 }, changeCount: 1, sync: vi.fn(async () => 'failed') }
    rerender(changed)
    await act(() => vi.advanceTimersByTimeAsync(PUSH_AFTER_MS))
    rerender({ ...changed, syncing: true })
    rerender({ ...changed, syncError: {} })
    rerender(changed) // the error sheet closed
    await act(() => vi.advanceTimersByTimeAsync(4 * 60 * 1000))
    expect(changed.sync).toHaveBeenCalledTimes(1)
    await act(() => vi.advanceTimersByTimeAsync(2 * 60 * 1000))
    expect(changed.sync).toHaveBeenCalledTimes(2)
    vi.useRealTimers()
  })
})
