import { useState, useEffect, useRef, useMemo } from 'react'
import { toast } from 'sonner'
import { getTree, getBlob, getBlobBase64, fileOn, isOutOfDate, commitTree, isNetworkError, getLatestCommitSha, changedFileCount, compareCommits, blobSha, encodeText, uploadBlob } from '../lib/github.js'
import { cache } from '../lib/cache.js'
import { storage, localChanges } from '../lib/storage.js'
import { describeSyncError } from '../lib/syncErrors.js'
import {
  empty, normalize, count, virtualFiles, changedPaths, conflicts, targetOf, settle, treeEntries, commitMessage, filesAfter,
} from '../lib/changes.js'
import { resolveConflicts } from '../lib/merge.js'
import { displayName } from '../lib/files.js'
import { isStale } from '../lib/treeOrder.js'

const PREFETCH_WORKERS = 4
const PULL_WAIT_MS = 15000 // how long Folio shows loading instead of a stored copy while GitHub's latest comes (opening, coming back to the screen)
const UNSAVED = 'unsaved-changes' // the toast shown while local changes can't be stored
const MERGE_ROUNDS = 3 // a merge reads what changed while it read the files again, this many times in all

// Download every note not yet on this device, so all of them open offline.
async function downloadNotes(files) {
  const shas = [...new Set(
    Object.entries(files).filter(([path]) => path.endsWith('.md')).map(([, f]) => f.sha)
  )]
  const queue = []
  for (const sha of shas) if (!(await cache.hasBlob(sha))) queue.push(sha)
  const worker = async () => {
    while (queue.length) {
      try {
        await getBlobBase64(queue.pop())
      } catch (e) {
        if (isNetworkError(e)) return // offline: the rest would fail too
      }
    }
  }
  await Promise.all(Array.from({ length: PREFETCH_WORKERS }, worker))
}

// One download at a time; a request while one runs is done right after it,
// with the newest tree.
let prefetching = false
let prefetchNext = null
async function prefetchNotes(files) {
  if (prefetching) {
    prefetchNext = files
    return
  }
  prefetching = true
  try {
    await downloadNotes(files)
  } finally {
    prefetching = false
  }
  if (prefetchNext) {
    const next = prefetchNext
    prefetchNext = null
    prefetchNotes(next)
  }
}

// Remote tree + local changes for one repo, and syncing between them.
// Works offline from the last tree and notes saved on this device.
// `onDone(message)` is called after a sync step succeeds (App shows a toast), `onMoved([[from, to]])` when a merge gave
// files here another name (App's open page follows them).
export function useRepo(repo, onDone, onMoved) {
  const onMovedRef = useRef(onMoved)
  onMovedRef.current = onMoved
  const [remote, setRemote] = useState(null)
  const remoteRef = useRef(null)
  const [error, setError] = useState('')
  const [online, setOnline] = useState(() => navigator.onLine)
  const [changes, setChanges] = useState(empty)
  const changesRef = useRef(changes)
  const [syncing, setSyncing] = useState(false)
  const [syncState, setSyncState] = useState('idle') // idle | error | offline
  // GitHub has commits this device hasn't pulled: { files } (changed-file
  // count, null when unknown), or null when up to date
  const [incoming, setIncoming] = useState(null)
  const [syncError, setSyncError] = useState(null) // { ...describeSyncError(), retry } after a failed action
  const [catchingUp, setCatchingUp] = useState(false) // pulling what's new on coming back: the content waits (loading), never older than GitHub
  const knownCommitSha = useRef(null)
  const busy = useRef(false) // a sync step is running: another waits for none, it's ignored (a double tap)
  const flashTimer = useRef()
  const beforeFailure = useRef(null) // only retry the paths this tab changed while storage was full
  const stored = useRef(true) // the local changes in memory are the ones stored (false while storage is full)
  const channel = useRef(null) // to the other tabs of this repo: GitHub's state after a pull or push
  // GitHub's trees in the order they were asked for: each request (and a push, whose state is the newest) takes the next
  // number, and a tree asked for before the one shown is never shown over it (a slow answer coming in late)
  const treeOrder = useRef(0)
  const shownOrder = useRef(0)

  useEffect(() => {
    if (!repo) return
    const snapshot = localChanges.get(repo)
    if (!snapshot) toast.error('Couldn’t read pending changes on this device.')
    changesRef.current = normalize(snapshot)
    stored.current = !!snapshot
    beforeFailure.current = null
    setChanges(changesRef.current)
    setRemoteTree(null)
    setError('')
    let cancelled = false
    // A repo opens with GitHub's latest: a repo never opened here is downloaded, and
    // a stored one is pulled when it has nothing unsynced, Folio waiting up to
    // PULL_WAIT_MS before showing the stored copy (offline, slow or failing GitHub),
    // which the latest then replaces if it still has nothing unsynced (typing saved first) and no sync is running. With
    // unsynced changes, the stored copy stays until Sync or Pull: it's only checked
    // against GitHub (the Sync badge shows if it's behind).
    cache.getTree(repo).then(async tree => {
      if (cancelled) return
      if (!tree?.commitSha || remoteRef.current) return refresh()
      const clean = () => count(changesRef.current) === 0
      if (clean() && navigator.onLine) {
        const order = ++treeOrder.current
        const latest = getTree()
        const timeout = new Promise(resolve => setTimeout(resolve, PULL_WAIT_MS))
        const first = await Promise.race([latest.catch(() => null), timeout])
        if (cancelled) return
        if (first) return applyTree(first, order)
        // Late: the stored copy is open by now. Typing in an open note is saved first (as Pull does), and the latest
        // replaces it only when that left nothing unsynced and no sync step is running
        latest.then(t => {
          if (cancelled || busy.current) return
          window.dispatchEvent(new Event('folio:flush'))
          if (clean()) applyTree(t, order)
        }, () => {})
      }
      setRemoteTree(tree)
      knownCommitSha.current = tree.commitSha
      prefetchNotes(tree.files)
      checkRemote()
    })
    return () => { cancelled = true }
  }, [repo])

  useEffect(() => {
    const goOnline = () => { setOnline(true); remoteRef.current ? checkRemote() : refresh() }
    const goOffline = () => setOnline(false)
    window.addEventListener('online', goOnline)
    window.addEventListener('offline', goOffline)
    return () => {
      window.removeEventListener('online', goOnline)
      window.removeEventListener('offline', goOffline)
    }
  }, [repo])

  useEffect(() => () => clearTimeout(flashTimer.current), [])

  // Other tabs of the same repo: their local changes as they store them, and GitHub's state after they pull or push, so
  // every tab shows the same and none overwrites another's changes (the last typing in one note wins)
  useEffect(() => {
    if (!repo) return
    const unwatch = localChanges.watch(repo, next => adopt(normalize(next)))
    const ch = typeof BroadcastChannel === 'function' ? new BroadcastChannel(`folio-tree:${repo}`) : null
    channel.current = ch
    if (ch) ch.onmessage = ({ data: tree }) => {
      if (!tree?.commitSha || tree.commitSha === remoteRef.current?.commitSha) return
      shownOrder.current = ++treeOrder.current // newer than what this tab asked for before it
      setRemoteTree(tree)
      knownCommitSha.current = tree.commitSha
      setIncoming(null)
    }
    return () => { unwatch(); ch?.close(); channel.current = null }
  }, [repo])

  // Local changes another tab stored, as this tab's (its own are the same when they're stored)
  function adopt(next) {
    if (!stored.current) return
    changesRef.current = next
    setChanges(next)
  }

  // GitHub's state this tab now has, stored and told to the other tabs
  function shareTree(tree) {
    cache.setTree(repo, tree)
    channel.current?.postMessage(tree)
  }

  const virtual = useMemo(() => remote ? virtualFiles(remote.files, changes) : {}, [remote, changes])
  const changed = useMemo(() => changedPaths(changes), [changes])

  function setRemoteTree(tree) {
    remoteRef.current = tree
    setRemote(tree)
  }

  function update(fn) {
    const prev = (stored.current && localChanges.get(repo)) || changesRef.current
    const next = fn(prev)
    changesRef.current = next
    keep(next, prev)
    setChanges(next)
    dropUnusedUploads(prev, next)
  }

  // The local changes stored on this device; when they can't be (storage full), a message that stays until they are
  function keep(next, prev) {
    const baseline = beforeFailure.current ?? prev
    stored.current = localChanges.set(repo, next, baseline)
    beforeFailure.current = stored.current ? null : baseline
    if (stored.current) return toast.dismiss(UNSAVED)
    toast.error("Changes can't be saved on this device: its storage is full. Sync now, or they're lost when Folio closes.", { id: UNSAVED, duration: Infinity })
  }

  // Bytes of files added on this device that no change uses any more
  // (discarded, deleted, replaced again) and GitHub doesn't have
  function dropUnusedUploads(prev, next) {
    if (!stored.current || !Object.keys(prev.uploads).length) return
    const kept = new Set(Object.values(next.uploads))
    const removed = new Set(Object.values(prev.uploads).filter(sha => !kept.has(sha)))
    if (!removed.size) return
    try {
      for (const [, other] of localChanges.others(repo, true)) {
        for (const sha of Object.values(other.uploads)) kept.add(sha)
      }
    } catch { return } // A shared blob is only disposable when all references are known.
    const remoteShas = new Set(Object.values(remoteRef.current?.files ?? {}).map(f => f.sha))
    for (const sha of removed) {
      if (!kept.has(sha) && !remoteShas.has(sha)) cache.deleteBlob(sha)
    }
  }

  async function pull() {
    const order = ++treeOrder.current
    return applyTree(await getTree(), order)
  }

  // GitHub's latest tree (getTree, asked for as `order`) as this device's: shown, stored, its notes downloaded. One asked
  // for before the tree shown now is older than it: the one shown stays, and is the latest. So does one whose commit is
  // older than the shown one's (GitHub can answer with the branch as it was just before a push): showing it would bring
  // back what was removed. Offline while that's checked, the shown one stays
  async function applyTree(latest, order) {
    if (order < shownOrder.current) return remoteRef.current
    const held = remoteRef.current
    if (held?.commitSha && latest.commitSha !== held.commitSha) {
      let status
      try {
        status = await compareCommits(held.commitSha, latest.commitSha)
      } catch (e) {
        if (!isNetworkError(e)) throw e
        setOnline(false)
        return held
      }
      if (order < shownOrder.current || remoteRef.current !== held) return remoteRef.current // a newer one came meanwhile
      if (isStale(status)) return held
    }
    shownOrder.current = order
    setRemoteTree(latest)
    setOnline(true)
    shareTree(latest)
    prefetchNotes(latest.files)
    knownCommitSha.current = latest.commitSha
    setIncoming(null)
    return latest
  }

  // Whether GitHub has commits this device hasn't pulled (resolves to true then); downloads nothing. A conditional request:
  // when nothing changed GitHub answers "not modified", which doesn't count against its hourly limit
  async function checkRemote() {
    if (!navigator.onLine || !knownCommitSha.current) return false
    try {
      const sha = await getLatestCommitSha()
      setOnline(true)
      const known = knownCommitSha.current
      if (sha === known) { setIncoming(null); return false }
      const files = await changedFileCount(known, sha)
      if (knownCommitSha.current === known) setIncoming({ files }) // not pulled meanwhile
      return true
    } catch (e) {
      if (isNetworkError(e)) setOnline(false)
      return false
    }
  }

  // Offline, no access (GitHub answers a repo the token can't see as missing: a share link to someone else's repo), or broken
  function handleError(e) {
    if (e?.status === 404) return setError(`You can't open ${repo}: it doesn't exist, or your GitHub token has no access to it. Ask its owner to add you on GitHub, or switch to another repo.`)
    if (!isNetworkError(e)) return setError('Failed to load files.')
    setOnline(false)
    if (!remoteRef.current) setError('You\'re offline, and this repo isn\'t saved on this device yet.')
  }

  // What changed both here and on GitHub since this device had it, merged into the local changes so nothing is lost
  // (lib/merge.js: line by line for text, both kept for other files); a toast names what was merged. Typing in an open
  // note is saved first
  // The files are read first, then merged: one that changed here while they were read (a rename only, now edited too) is
  // read and merged in another round, so none is ever merged without GitHub's text. Rejects when changes keep coming in
  // (a sync then never pushes over what wasn't merged)
  async function mergeConflicts(latest) {
    window.dispatchEvent(new Event('folio:flush'))
    const texts = {}
    const ready = new Map() // orig -> how it was when it was read (`how`)
    const how = (ch, orig) => `${orig in ch.edits} ${targetOf(ch, orig)}` // edited here or not, and its name here
    let merged = []
    for (let round = 0; round < MERGE_ROUNDS; round++) {
      const ch = changesRef.current
      const origs = conflicts(ch, latest.files)
      if (!origs.length) break
      for (const orig of origs) {
        const remote = latest.files[orig]
        const edited = orig in ch.edits
        if (ready.get(orig) === how(ch, orig)) continue
        const other = remote ?? latest.files[targetOf(ch, orig)] // gone from its old name: the one at its new name here
        if (edited && other) texts[orig] = { base: ch.base[orig] ? await getBlob(ch.base[orig]) : '', remote: await getBlob(other.sha) }
        // gone from GitHub, kept here only moved: its bytes are uploaded again, so this device must have them
        else if (!remote && ch.moves[orig] && !edited && !(orig in ch.uploads)) await getBlobBase64(ch.base[orig])
        ready.set(orig, how(ch, orig))
      }
      let moved = []
      update(current => {
        const result = resolveConflicts(current, latest.files, conflicts(current, latest.files).filter(orig => ready.get(orig) === how(current, orig)), texts)
        merged = [...merged, ...result.merged]
        moved = result.moved
        return result.changes
      })
      if (moved.length) onMovedRef.current?.(moved)
    }
    if (conflicts(changesRef.current, latest.files).length) throw Object.assign(new Error('Files kept changing while they were merged with GitHub. Try again.'), { step: 'merge' })
    if (merged.length) toast.success(`Merged with GitHub: ${merged.map(displayName).join(', ')}`, { description: 'Changed both here and on GitHub. Both versions are kept where they overlap.' })
  }

  // Fetch the latest tree; what changed on both sides is merged
  async function fetchLatest() {
    const latest = await complete(await pull())
    setError('')
    await mergeConflicts(latest)
  }

  async function refresh() {
    try {
      await fetchLatest()
    } catch (e) {
      handleError(e)
    }
  }

  function flash(state) {
    clearTimeout(flashTimer.current)
    setSyncState(state)
    flashTimer.current = setTimeout(() => setSyncState('idle'), 2000)
  }

  // Commit all local changes on top of `latest`. Changes made while the
  // commit was in flight are kept. GitHub's new state is worked out here
  // rather than fetched, so a dropped connection right after the commit
  // can't leave pushed changes looking unsynced.
  async function push(latest) {
    const committed = changesRef.current
    if (!count(committed)) return
    const onGitHub = new Set(Object.values(latest.files).map(f => f.sha)) // a duplicate's bytes may be there already
    for (const sha of new Set(Object.values(committed.uploads))) if (!onGitHub.has(sha)) await uploadBlob(sha)
    const { commitSha, treeSha } = await commitTree(latest, treeEntries(committed, latest.files), commitMessage(committed))
    storage.addPushed(repo, commitSha) // Recent updates marks it as this device's
    const editShas = {}
    for (const [orig, text] of Object.entries(committed.edits)) {
      editShas[orig] = await blobSha(text)
      cache.setBlob(editShas[orig], encodeText(text))
    }
    window.dispatchEvent(new Event('folio:flush'))
    const originals = {}
    const pending = (stored.current && localChanges.get(repo)) || changesRef.current
    for (const orig of Object.keys(committed.edits)) {
      if (committed.base[orig] && !(orig in pending.edits) && !(orig in pending.uploads) && pending.moves[orig] !== null) {
        // The push already succeeded. If offline, settle can still point at the previous blob.
        originals[orig] = await getBlob(committed.base[orig]).catch(() => undefined)
      }
    }
    const after = { ...latest, commitSha, treeSha, files: filesAfter(latest.files, committed, editShas) }
    shownOrder.current = ++treeOrder.current // newer than any tree asked for before the push
    setRemoteTree(after)
    shareTree(after)
    knownCommitSha.current = commitSha
    update(current => settle(current, committed, after.files, originals))
    pull().catch(() => {}) // anything else that changed; offline is fine
  }

  // Runs `task` while no other tab of this repo runs a sync step (it waits for theirs), starting from the local changes as
  // stored: another tab may have just pushed them
  function exclusive(task) {
    const locked = () => {
      if (stored.current) adopt(localChanges.get(repo) ?? changesRef.current)
      return task()
    }
    return navigator.locks ? navigator.locks.request(`folio-sync:${repo}`, locked) : locked()
  }

  // Runs a sync step, after the typing in an open note is saved; one at a time, across tabs too (one asked for meanwhile in this tab is ignored): success reports through onDone, failure flashes on the Sync
  // button; `quiet` reports nothing on success (the automatic sync). A task returning false ends without a toast. Offline isn't an error (the button says Offline); anything
  // else opens the error sheet, whose Try again repeats `retry`. Resolves to how it went: true (done), 'failed' (not offline: the sheet is open)
  // or false (another step was running).
  async function run(task, retry, doneMessage = 'Synced', quiet = false) {
    if (busy.current) return false
    busy.current = true
    window.dispatchEvent(new Event('folio:flush')) // typing in an open note first
    setSyncing(true)
    setSyncError(null)
    try {
      if (await exclusive(task) !== false && !quiet) onDone?.(doneMessage)
    } catch (e) {
      if (isNetworkError(e)) {
        setOnline(false)
        flash('offline')
      } else {
        flash('error')
        setSyncError({ ...describeSyncError(e), retry })
        busy.current = false
        setSyncing(false)
        return 'failed'
      }
    }
    busy.current = false
    setSyncing(false)
    return true
  }

  // GitHub's latest with every file this device touched in it: when GitHub cut the listing short (a very large repo),
  // a file left out isn't taken for removed, nor a new name for free; each one is asked for
  async function complete(latest) {
    if (!latest.truncated) return latest
    const missing = [...new Set(Object.keys(changesRef.current.base).flatMap(orig => [orig, targetOf(changesRef.current, orig)]))].filter(path => path !== null && !latest.files[path])
    if (!missing.length) return latest
    const files = { ...latest.files }
    for (const orig of missing) {
      const found = await fileOn(orig, latest.branch)
      if (found) files[orig] = found
    }
    return { ...latest, files }
  }

  const SYNC_TRIES = 3 // another device pushing in between: pulled, merged and pushed again, this many times in all

  // Pull, merge what changed on both sides, push. `quiet`: no "Synced" toast when it works (Folio syncing by itself)
  function sync(quiet = false) {
    return run(async () => {
      for (let tries = 1; ; tries++) {
        const latest = await complete(await pull())
        setError('')
        await mergeConflicts(latest)
        try {
          return await push(latest)
        } catch (e) {
          if (tries >= SYNC_TRIES || !isOutOfDate(e)) throw e
        }
      }
    }, () => sync(), 'Synced', quiet)
  }

  // Pull only, from the Sync menu (`quiet`: by itself, no "Pulled" toast); local changes stay, merged. `hide`: the
  // content shows loading meanwhile (`catchingUp`, typing saved first by run), for up to PULL_WAIT_MS
  function pullChanges(quiet = false, hide = false) {
    return run(hide ? hidden(fetchLatest) : fetchLatest, () => pullChanges(), 'Pulled', quiet)
  }

  function hidden(task) {
    return async () => {
      setCatchingUp(true)
      const timer = setTimeout(() => setCatchingUp(false), PULL_WAIT_MS)
      try {
        return await task()
      } finally {
        clearTimeout(timer)
        setCatchingUp(false)
      }
    }
  }

  // Drop every local change, including typing not yet reported by an open note
  function discardAll() {
    window.dispatchEvent(new Event('folio:flush'))
    if (!localChanges.clear(repo)) {
      toast.error("Couldn’t discard changes on this device.")
      return false
    }
    stored.current = true
    beforeFailure.current = null
    toast.dismiss(UNSAVED)
    const prev = changesRef.current
    changesRef.current = empty()
    setChanges(changesRef.current)
    dropUnusedUploads(prev, changesRef.current)
    return true
  }

  return {
    remote, error, online, virtual, changes, changed, changeCount: count(changes),
    syncing, catchingUp, syncState, incoming, syncError, dismissSyncError: () => setSyncError(null), update, latest: () => changesRef.current,
    remoteFiles: () => remoteRef.current?.files ?? {}, // GitHub's files as they are now (in a callback after a wait)
    sync, pullChanges, checkRemote, discardAll,
  }
}
