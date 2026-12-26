import { useState, useEffect, useRef } from 'react'
import { toast } from 'sonner'
import { getBlob, isNetworkError, isNotText } from '../lib/github.js'
import { withFixedDates } from '../lib/markdown.js'
import { noteTables } from '../lib/noteTables.js'
import { withKeys, withKeysFirst } from '../lib/frontmatter.js'

const SAVE_DELAY_MS = 400

// GitHub's version of a note; '' for one created on this device
const fetchOriginal = sha => sha === null ? Promise.resolve('') : getBlob(sha)

// A note's text and GitHub's version of it. Typing is reported through
// onEdit(content, original) after a pause, on close, before a reload and
// before Sync. Mount once per note. `beginEdit()` and `endEdit()` frame a time in the editor: when it
// ends, or the note closes before it does, every date in the note is written in one form
// (`withFixedDates`) and, when the text was changed, the properties `required` (a planner's date and repeat) it lacks come back, empty
// (put in `order`, a planner's: description, date, repeat on top);
// closing the tab saves the typing as it is. `onEdited(before, after)` then gets the text as it was and is, for what's kept
// by what the text says (table settings, by column names): not while typing, when a half-typed table isn't one. It's
// told early when the app goes to the background or before a sync or a rename, unless a table is broken just then.
export function useNote(entry, edited, onEdit, required, order, onEdited) {
  const [content, setContent] = useState('')
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(null) // why it can't be shown: 'offline' | 'notText' | 'failed'; null when it is
  const originalRef = useRef(null)
  const originalShaRef = useRef() // the GitHub version `originalRef` holds
  const pendingRef = useRef(null)
  const onEditRef = useRef(onEdit)
  const onEditedRef = useRef(onEdited)
  const latestRef = useRef(null) // the text as shown
  const toldRef = useRef(null) // while editing, the text `onEdited` last knew
  const editingRef = useRef(false)
  const startRef = useRef(null)
  const finishRef = useRef(null) // optional formatting limited to the edited accordion // the text when editing began
  const shaRef = useRef(entry.sha) // the GitHub version being loaded or shown; an older load that ends later is ignored
  const loadedRef = useRef(false) // a version has loaded (the text is shown)
  const editedRef = useRef(edited) // this device's text of the note in the local changes, as of the last render
  editedRef.current = edited
  const requiredRef = useRef(required)
  requiredRef.current = required
  const orderRef = useRef(order)
  orderRef.current = order
  const retries = useRef(new Set()) // 'online' listeners loading a version again: removed when the note closes

  useEffect(() => { onEditRef.current = onEdit }, [onEdit])
  useEffect(() => { onEditedRef.current = onEdited }, [onEdited])

  function show(value) {
    latestRef.current = value
    setContent(value)
  }

  function flush() {
    if (pendingRef.current === null || originalRef.current === null) return
    onEditRef.current(pendingRef.current, originalRef.current)
    pendingRef.current = null
  }

  function tellEdited() {
    const [before, after] = [toldRef.current, latestRef.current]
    if (before === null || before === after) return
    toldRef.current = after
    onEditedRef.current?.(before, after)
  }

  // Interrupted: saves the typing, and tells of it only while every table is still one
  function pause() {
    flush()
    const [before, after] = [toldRef.current, latestRef.current]
    if (before === null || before === after) return
    const count = text => noteTables(text).filter(Boolean).length
    if (count(after) >= count(before)) tellEdited()
  }

  // GitHub's version `sha`: the first one shows this device's text (or it); a later one (e.g. after Sync) is shown only
  // when nothing is edited locally. Without GitHub's version edits can't be tracked, so none are allowed. Offline, it's
  // asked for again once back online; a later one that fails leaves the note shown as it is (edits compared with the
  // version before) rather than taking it off the screen
  function load(sha) {
    fetchOriginal(sha).then(original => {
      if (shaRef.current !== sha) return
      originalRef.current = original
      originalShaRef.current = sha
      if (!loadedRef.current) show(editedRef.current ?? original)
      else if (editedRef.current === undefined && pendingRef.current === null) show(original)
      loadedRef.current = true
      setLoadError(null)
    }).catch(e => {
      if (shaRef.current !== sha) return
      if (isNetworkError(e)) {
        const retry = () => { retries.current.delete(retry); if (shaRef.current === sha) load(sha) }
        retries.current.add(retry)
        window.addEventListener('online', retry, { once: true })
      }
      if (!loadedRef.current) setLoadError(isNetworkError(e) ? 'offline' : isNotText(e) ? 'notText' : 'failed')
    }).finally(() => {
      if (shaRef.current === sha) setLoading(false)
    })
  }

  useEffect(() => {
    load(entry.sha)

    const hidden = () => { if (document.visibilityState === 'hidden') pause() }
    window.addEventListener('pagehide', pause)
    window.addEventListener('folio:flush', pause)
    document.addEventListener('visibilitychange', hidden)
    return () => {
      window.removeEventListener('pagehide', pause)
      window.removeEventListener('folio:flush', pause)
      document.removeEventListener('visibilitychange', hidden)
      for (const retry of retries.current) window.removeEventListener('online', retry)
      const done = fixed()
      if (done !== latestRef.current) pendingRef.current = latestRef.current = done
      flush()
      tellEdited()
    }
  }, [])

  useEffect(() => {
    if (pendingRef.current === null) return
    const timer = setTimeout(flush, SAVE_DELAY_MS)
    return () => clearTimeout(timer)
  }, [content])

  // The file changed on GitHub (e.g. after Sync): compare edits against the new version
  useEffect(() => {
    if (entry.sha === shaRef.current) return
    shaRef.current = entry.sha
    load(entry.sha)
  }, [entry.sha])

  // Its text changed in the local changes by something else (a link rewritten by a rename, a widget's edit): shown,
  // so typing goes on from it rather than saving the old text over it. With its local changes gone (its latest version
  // restored, discarded in another tab) that's GitHub's text, once it's here (`load` shows one still on its way). Typing
  // not reported yet wins
  useEffect(() => {
    if (!loadedRef.current || pendingRef.current !== null) return
    const now = edited ?? (originalShaRef.current === entry.sha ? originalRef.current : null)
    if (now !== null && now !== latestRef.current) show(now)
  }, [edited])

  function change(value) {
    pendingRef.current = value
    show(value)
  }

  // The text with its dates written in one form and its required properties back, after editing. If that fails, the text as typed
  // (saved as it is) and a message: leaving the editor must never get stuck on it
  function fixed() {
    const latest = latestRef.current
    if (!editingRef.current || latest === null) return latest
    try {
      if (finishRef.current) return finishRef.current(latest)
      const dated = withFixedDates(latest)
      if (!requiredRef.current?.length || latest === startRef.current) return dated
      const kept = withKeys(dated, requiredRef.current)
      return kept !== dated && orderRef.current?.length ? withKeysFirst(kept, orderRef.current) : kept
    } catch (error) {
      console.error(error)
      toast.error("The dates couldn't be formatted. The note is saved as typed.")
      return latest
    }
  }

  function beginEdit(finish = null) {
    finishRef.current = finish
    editingRef.current = true
    startRef.current = toldRef.current = latestRef.current
  }

  function endEdit() {
    const done = fixed()
    editingRef.current = false
    if (done !== latestRef.current) change(done)
    flush()
    tellEdited()
    toldRef.current = null
  }

  return { content, change, loading, loadError, beginEdit, endEdit }
}
