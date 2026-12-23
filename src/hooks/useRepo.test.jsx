// @vitest-environment jsdom
// The sync flow end to end, through the real useRepo, against a GitHub faked in memory (lib/github.js) and no offline
// cache: pull, merge what changed on both sides, push; another device pushing in between; going offline.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'
import { setEdit, rename, remove } from '../lib/changes.js'

const server = vi.hoisted(() => ({ tree: null, blobs: {}, commits: [], refuse: 0, offline: false, onRead: null, treeCalls: 0, hold: null, stale: null }))

vi.mock('../lib/cache.js', () => ({
  cache: { getTree: async () => undefined, setTree: async () => {}, getBlob: async () => undefined, setBlob: async () => {}, deleteBlob: vi.fn(), hasBlob: async () => false },
}))

vi.mock('../lib/github.js', async importActual => {
  const actual = await importActual()
  const offline = () => { if (server.offline) throw Object.assign(new Error('Failed to fetch'), { name: 'HttpError' }) }
  return {
    ...actual,
    // GitHub's tree as it is when asked; `hold` ({ call, until }): that call's answer waits for `until` (a slow one)
    getTree: async () => {
      offline()
      const tree = structuredClone(server.stale ?? server.tree) // `stale`: GitHub still answering with the branch before a push
      if (++server.treeCalls === server.hold?.call) await server.hold.until
      return tree
    },
    getBlob: async sha => { offline(); const text = server.blobs[sha]; await server.onRead?.(sha); return text },
    getBlobBase64: async sha => btoa(server.blobs[sha] ?? ''),
    getLatestCommitSha: async () => { offline(); return server.tree.commitSha },
    changedFileCount: async () => 1,
    compareCommits: async (base, head) => { offline(); return head === 'c1' && base !== 'c1' ? 'behind' : 'ahead' },
    uploadBlob: async () => {},
    fileOn: async path => server.tree.files[path] ?? null,
    commitTree: async (latest, entries, message) => {
      offline()
      if (latest.commitSha !== server.tree.commitSha || server.refuse > 0) {
        server.refuse = Math.max(0, server.refuse - 1)
        throw Object.assign(new Error('Update is not a fast forward'), { status: 422, step: 'save' })
      }
      const n = server.commits.length + 2
      const files = { ...server.tree.files }
      for (const e of entries) {
        if (e.sha === null) { delete files[e.path]; continue }
        const sha = e.content !== undefined ? await actual.blobSha(e.content) : e.sha
        if (e.content !== undefined) server.blobs[sha] = e.content
        files[e.path] = { sha, mode: e.mode }
      }
      server.onCommit?.()
      server.onCommit = null
      server.commits.push({ entries, message })
      server.tree = { ...server.tree, commitSha: `c${n}`, treeSha: `t${n}`, files }
      return { commitSha: `c${n}`, treeSha: `t${n}` }
    },
  }
})

const { useRepo } = await import('./useRepo.js')

// GitHub's note `a.md` with `text`, as one more commit
function onGitHub(text, sha) {
  server.blobs[sha] = text
  const n = server.commits.length + 100
  server.tree = { ...server.tree, commitSha: `remote${n}`, treeSha: `rt${n}`, files: { ...server.tree.files, 'a.md': { sha, mode: '100644' } } }
}

async function opened() {
  const hook = renderHook(() => useRepo('me/notes', () => {}))
  await waitFor(() => expect(hook.result.current.remote).not.toBeNull())
  return hook
}

// This device's edit of `a.md` to `text`
function edit({ result }, text, path = 'a.md') {
  act(() => result.current.update(ch => setEdit(ch, result.current.virtual[path], text, server.blobs[result.current.virtual[path].sha])))
}

beforeEach(() => {
  localStorage.clear()
  server.blobs = { a1: 'one\ntwo\nthree\n' }
  server.tree = { branch: 'main', commitSha: 'c1', treeSha: 't1', truncated: false, files: { 'a.md': { sha: 'a1', mode: '100644' } } }
  server.commits = []
  server.refuse = 0
  server.offline = false
  server.onRead = null
  server.onCommit = null
  server.treeCalls = 0
  server.hold = null
  server.stale = null
})

describe('sync', () => {
  it('keeps what it pushed when GitHub still answers with the branch from before the push', async () => {
    server.blobs.b1 = 'x\n'
    server.tree.files['b.md'] = { sha: 'b1', mode: '100644' }
    const hook = await opened()
    server.stale = structuredClone(server.tree) // c1, with b.md
    act(() => hook.result.current.update(ch => remove(ch, hook.result.current.virtual, 'b.md', false)))
    await act(() => hook.result.current.sync(true))
    await act(async () => { await new Promise(r => setTimeout(r)) })
    expect(server.tree.files['b.md']).toBeUndefined()
    expect(hook.result.current.remote.files['b.md']).toBeUndefined()
    expect(hook.result.current.remote.commitSha).toBe(server.tree.commitSha)
  })

  it('pushes this device\'s changes', async () => {
    const hook = await opened()
    edit(hook, 'one\nTWO\nthree\n')
    await act(() => hook.result.current.sync(true))
    expect(server.commits).toHaveLength(1)
    expect(server.blobs[server.tree.files['a.md'].sha]).toBe('one\nTWO\nthree\n')
    expect(hook.result.current.changeCount).toBe(0)
  })

  it('merges what changed on GitHub meanwhile, keeping both', async () => {
    const hook = await opened()
    edit(hook, 'one\nmine\nthree\n')
    onGitHub('one\ntheirs\nthree\nfour\n', 'a2')
    await act(() => hook.result.current.sync(true))
    expect(server.blobs[server.tree.files['a.md'].sha]).toBe('one\nmine\ntheirs\nthree\nfour\n')
    expect(hook.result.current.changeCount).toBe(0)
  })

  it('pulls, merges and pushes again when another device pushed first', async () => {
    const hook = await opened()
    edit(hook, 'one\nTWO\nthree\n')
    server.refuse = 1
    let result
    await act(async () => { result = await hook.result.current.sync(true) })
    expect(result).toBe(true)
    expect(server.commits).toHaveLength(1)
    expect(hook.result.current.syncError).toBeNull()
  })

  it('merges a file edited here while the merge read the others, never pushing over GitHub\'s change', async () => {
    server.blobs.b1 = 'x\ny\nw\n'
    server.tree.files['b.md'] = { sha: 'b1', mode: '100644' }
    const hook = await opened()
    edit(hook, 'one\nmine\nthree\n')
    act(() => hook.result.current.update(ch => rename(ch, hook.result.current.virtual, 'b.md', 'c.md', false)))
    onGitHub('one\ntheirs\nthree\n', 'a2')
    server.blobs.b2 = 'X\ny\nw\n'
    server.tree.files['b.md'] = { sha: 'b2', mode: '100644' }
    // While the merge reads a.md, the renamed note is edited here
    server.onRead = sha => { if (sha === 'a2') { server.onRead = null; edit(hook, 'x\ny\nw\nz\n', 'c.md') } }
    await act(() => hook.result.current.sync(true))
    expect(server.blobs[server.tree.files['c.md'].sha]).toBe('X\ny\nw\nz\n')
    expect(server.tree.files['b.md']).toBeUndefined()
    expect(hook.result.current.changeCount).toBe(0)
  })

  it('renames a note without overwriting another device\'s with that name', async () => {
    const hook = await opened()
    act(() => hook.result.current.update(ch => rename(ch, hook.result.current.virtual, 'a.md', 'b.md', false)))
    server.blobs.b1 = 'theirs\n'
    server.tree = { ...server.tree, commitSha: 'remote1', files: { ...server.tree.files, 'b.md': { sha: 'b1', mode: '100644' } } }
    await act(() => hook.result.current.sync(true))
    expect(server.tree.files).toEqual({ 'b.md': { sha: 'b1', mode: '100644' }, 'b (this device).md': { sha: 'a1', mode: '100644' } })
    expect(hook.result.current.changeCount).toBe(0)
  })

  it('never shows a tree asked for before a newer push', async () => {
    const hook = await opened() // GitHub's tree asked for once
    let release
    server.hold = { call: 3, until: new Promise(r => { release = r }) } // the pull after the first push: slow
    edit(hook, 'one\nTWO\nthree\n')
    await act(() => hook.result.current.sync(true))
    edit(hook, 'one\nTWO\nTHREE\n')
    await act(() => hook.result.current.sync(true))
    await act(async () => { release(); await new Promise(r => setTimeout(r)) })
    expect(server.commits).toHaveLength(2)
    expect(hook.result.current.remote.commitSha).toBe(server.tree.commitSha)
    expect(hook.result.current.virtual['a.md'].sha).toBe(server.tree.files['a.md'].sha)
  })

  it('keeps the changes and opens no error when offline', async () => {
    const hook = await opened()
    edit(hook, 'one\nTWO\nthree\n')
    server.offline = true
    await act(() => hook.result.current.sync(true))
    expect(server.commits).toHaveLength(0)
    expect(hook.result.current.changeCount).toBe(1)
    expect(hook.result.current.online).toBe(false)
    expect(hook.result.current.syncError).toBeNull()
  })
})

it('retains a return to the original text while the push is in flight', async () => {
  const hook = await opened()
  const original = server.blobs.a1
  edit(hook, 'draft')
  server.onCommit = () => hook.result.current.update(ch => setEdit(ch, hook.result.current.virtual['a.md'], original, original))
  await act(() => hook.result.current.sync(true))
  expect(hook.result.current.changes.edits['a.md']).toBe(original)
  await act(() => hook.result.current.sync(true))
  expect(server.blobs[server.tree.files['a.md'].sha]).toBe(original)
  expect(hook.result.current.changeCount).toBe(0)
})

it('retains the shared bytes of an upload pending in another repo', async () => {
  const { localChanges } = await import('../lib/storage.js')
  const { cache } = await import('../lib/cache.js')
  const { empty, upload } = await import('../lib/changes.js')
  const hook = await opened()
  const pending = upload(empty(), {}, 'photo.png', 'shared')
  localChanges.set('me/other', pending)
  act(() => hook.result.current.update(() => pending))
  act(() => hook.result.current.discardAll())
  expect(cache.deleteBlob).not.toHaveBeenCalledWith('shared')
  localChanges.clear('me/other')
  act(() => hook.result.current.update(() => pending))
  act(() => hook.result.current.discardAll())
  expect(cache.deleteBlob).toHaveBeenCalledWith('shared')
})
