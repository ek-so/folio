import { useState, useRef, useEffect, useLayoutEffect } from 'react'
import { flushSync } from 'react-dom'
import { Check, PencilSimple, LockSimple, LockOpen, ArrowUUpLeft, ArrowUUpRight } from '@phosphor-icons/react'
import { Popover, PopoverAnchor, PopoverContent } from './ui/popover.jsx'
import { Button } from './ui/button.jsx'
import { ButtonGroup, ButtonGroupSeparator } from './ui/button-group.jsx'
import Loading from './Loading.jsx'
import FilePage from './FilePage.jsx'
import ColumnSubmenu from './ColumnSubmenu.jsx'
import MarkdownPreview from './MarkdownPreview.jsx'
import Backlinks from './Backlinks.jsx'
import MarkdownEditor from './MarkdownEditor.jsx'
import { useNote } from '../hooks/useNote.js'
import { useReadOnly } from '../hooks/useRoles.js'
import { useUndo } from '../hooks/useUndo.js'
import { displayName } from '../lib/files.js'
import { frontMatter, withValue } from '../lib/frontmatter.js'
import { withFixedDates } from '../lib/markdown.js'
import { notePropertyActions } from '../lib/noteProperties.js'
import PropertyBadges from './PropertyBadges.jsx'
import { EmptyMessage } from './EmptyState.jsx'

// A note: its file name in the TitleBar (editing it renames the file), the
// whole markdown shown as preview; ✏️ in the title bar edits the markdown,
// starting where you were reading, and a double tap starts at the tapped
// word. Inside an accordion, the double tap edits only that accordion. While editing, Undo and Redo take the ⋯'s place (also Ctrl/⌘+Z, Shift+Ctrl/⌘+Z and Ctrl+Y: `useUndo`); a tap
// on them keeps the keyboard and the editor open. Edits save on their own; ✓ (same spot) switches back to preview, writing typed dates in one format.
// `locked` (lib/locks.js): nothing in it can be changed (no ✏️, double tap, ticks, list dragging, badges' values or
// links' edits); a lock icon takes ✏️'s place and unlocks it (`onToggleLock`, also Lock / Unlock in ⋯; none when the
// locks can't be saved). Renaming, moving and duplicating stay. A double tap on a locked note says so in a popover where it
// was tapped ("This note is locked", Unlock under it), with Unlock right there (the next double tap then edits). `editAt` ({ start, end }, a broken link's Open at
// link): once the note is read, it opens in the editor with that text selected (a locked note: the preview at that
// spot), then `onEditAtDone()`. For a reader (lib/roles.js) every note is locked, with no lock to see or open.
// Why a note can't be shown (useNote's `loadError`): offline, not text Folio can read, or GitHub didn't send it
const LOAD_ERRORS = {
  offline: "Couldn't open this note: it isn't saved on this device yet. It opens once you're back online.",
  notText: "Couldn't open this note: it isn't saved as UTF-8 text, so Folio can't show or edit it without changing it.",
  failed: "Couldn't open this note: GitHub didn't send it. Try again later.",
}

export default function Editor({ linkedBy, onOpenLink, path, entry, files, notes, onEditNotes, tagColors, edited, onEdit, onEdited, onNavigate, onOpenFile, columns, valueScope, backlinks, locked, isLocked, onToggleLock, editAt, onEditAtDone, onAttach }) {
  const { content, change, loading, loadError, beginEdit, endEdit } = useNote(entry, edited, onEdit, valueScope?.required, valueScope?.order, onEdited)
  // A property's change made on the text as it is after the one just before it, so two in one tap (a date and its
  // reminder) both stay
  const latest = useRef(content)
  latest.current = content
  const setProperty = (key, value) => { latest.current = withValue(latest.current, key, value); change(latest.current) }
  const readOnly = useReadOnly()
  const [mode, setMode] = useState('preview')
  const [accordion, setAccordion] = useState(null)
  const accordionState = useRef(new Set())
  const [editedAt, setEditedAt] = useState(null) // offset to show when back in preview
  const [lockedTap, setLockedTap] = useState(null) // { x, y }: a double tap on the locked note, answered there
  const textareaRef = useRef()
  const previewRef = useRef()
  const start = accordion?.before.length ?? 0
  const canEdit = text => !accordion || text.length >= start + accordion.after.length
    && text.startsWith(accordion.before) && text.endsWith(accordion.after)
  const history = useUndo(content, change, canEdit)
  // After an undo or redo, the cursor at the end of what changed
  const restore = at => {
    if (at === null) return
    requestAnimationFrame(() => { textareaRef.current?.focus(); textareaRef.current?.setSelectionRange(at - start, at - start) })
  }
  const keepFocus = e => e.preventDefault() // a tap on Undo or Redo doesn't take the focus out of the text

  // Inside the tap, so the textarea gets focus and mobile keyboards open
  // `pos`: markdown offset to put the cursor at (a double tap); ✏️ starts at
  // the first block on screen. `end`: the end of the text to select from `pos`
  function startEditing(pos = previewRef.current?.visibleOffset() ?? 0, end = pos, scope = null) {
    const before = content.slice(0, scope?.start ?? 0)
    const after = content.slice(scope?.end ?? content.length)
    if (scope) {
      beginEdit(text => {
        if (text.length < before.length + after.length || !text.startsWith(before) || !text.endsWith(after)) return text
        return before + withFixedDates(text.slice(before.length, text.length - after.length)) + after
      })
    } else {
      beginEdit()
      accordionState.current.clear()
    }
    history.breakGroup()
    flushSync(() => { setAccordion(scope ? { before, after, original: content } : null); setMode('edit') })
    const textarea = textareaRef.current
    if (!textarea) return
    const relative = at => scope && (at < scope.start || at >= scope.end) ? 0 : at - before.length
    textarea.setSelectionRange(relative(pos), relative(end))
    textarea.focus()
  }

  // The dates typed meanwhile are written as "17 Oct 2026, 14:30" on the way out (useNote)
  function finishEditing() {
    endEdit()
    setEditedAt(accordion ? null : textareaRef.current?.selectionStart ?? 0)
    setAccordion(null)
    setMode('preview')
  }

  const propertyActions = valueScope && !loading && !loadError && notePropertyActions({
    notes, path, text: content, scope: valueScope, tagColors, locked, isLocked,
    edit: (paths, transform, first) => {
      const next = transform(latest.current)
      if (next !== latest.current) { latest.current = next; change(next) }
      onEditNotes(paths.filter(p => p !== path), transform, first)
    },
  })

  // Locked while editing (from ⋯): back to the preview, its typing saved
  useEffect(() => { if (locked && mode === 'edit') finishEditing() }, [locked])
  // A sync or another view can replace the surrounding text while the editor is open.
  // An old range must never write into the new text.
  useLayoutEffect(() => {
    if (accordion && !canEdit(content)) finishEditing()
  }, [accordion, content])
  const changeUnlocked = locked ? undefined : change // nothing changes a locked note

  const fileName = displayName(path)
  const ready = !loading && !loadError

  // Open at link: the link selected in the editor, once the note is read
  useEffect(() => {
    if (!editAt || !ready) return
    const start = Math.min(editAt.start, content.length)
    if (locked) setEditedAt(start)
    else queueMicrotask(() => startEditing(start, Math.min(editAt.end, content.length))) // after this commit: it flushes a render
    onEditAtDone()
  }, [editAt, ready])

  const markdownEditor = mode === 'edit' && (
    <MarkdownEditor ref={textareaRef} content={accordion ? content.slice(start, content.length - accordion.after.length) : content} onChange={text => history.onChange(accordion ? accordion.before + text + accordion.after : text)} onUndo={() => restore(history.undo())} onRedo={() => restore(history.redo())} onDone={finishEditing} locked={accordion ? undefined : valueScope?.locked} files={files} path={path} inline={Boolean(accordion)} label={accordion ? "Edit accordion" : undefined} onAttach={onAttach} />
  )

  return (
    <FilePage
      linkedBy={linkedBy}
      onOpenLink={onOpenLink}
      path={path}
      name={fileName}
      changed={ready && edited !== undefined}
      extra={columns && !locked && <ColumnSubmenu columns={columns.columns} column={columns.column} onSelect={columns.onSelect} />}
      menu={mode !== 'edit'}
      actions={<>
        {mode === 'edit' && !locked && <ButtonGroup aria-label="Undo and redo">
          <Button variant="ghost-outline" size="icon" aria-label="Undo" tooltip="Undo" disabled={!history.canUndo} onPointerDown={keepFocus} onMouseDown={keepFocus} onClick={() => restore(history.undo())}>
            <ArrowUUpLeft />
          </Button>
          <ButtonGroupSeparator />
          <Button variant="ghost-outline" size="icon" aria-label="Redo" tooltip="Redo" disabled={!history.canRedo} onPointerDown={keepFocus} onMouseDown={keepFocus} onClick={() => restore(history.redo())}>
            <ArrowUUpRight />
          </Button>
        </ButtonGroup>}
        {readOnly ? null : locked ? (
          <Button variant="warning-light" size="icon" aria-label="Unlock" tooltip="Locked: tap to unlock" disabled={!onToggleLock} onClick={onToggleLock}>
            <LockSimple />
          </Button>
        ) : mode === 'edit' ? (
          <Button variant="success" size="icon" onClick={finishEditing} aria-label="Done" className="shrink-0">
            <Check />
          </Button>
        ) : ready && (
          <Button size="icon" onClick={() => startEditing()} aria-label="Edit" className="shrink-0">
            <PencilSimple />
          </Button>
        )}
      </>}
    >
      {loading || loadError ? (
        loading ? (
          <Loading kind="text" />
        ) : (
          <EmptyMessage size="lg" className="px-space">{LOAD_ERRORS[loadError]}</EmptyMessage>
        )
      ) : mode === 'edit' && !accordion ? markdownEditor : (
        <MarkdownPreview
          ref={previewRef}
          content={accordion?.original ?? content} path={path} files={files} scrollTo={editedAt} accordionState={accordionState}
          editAccordionAt={accordion ? start : undefined} accordionEditor={accordion && markdownEditor}
          onDoubleTap={accordion ? undefined : (pos, at, scope) => readOnly ? undefined : locked ? setLockedTap(at) : startEditing(pos, pos, scope)}
          onChange={accordion ? undefined : changeUnlocked} onOpenFile={onOpenFile} onNavigate={onNavigate}
          footer={<Backlinks links={backlinks} onOpen={onOpenFile} />}
        >
          <PropertyBadges props={ordered(frontMatter(content)?.props ?? [], valueScope?.order)} withReminders path={path} files={files} title="Properties" onChange={locked || accordion ? undefined : setProperty} {...(accordion ? undefined : propertyActions)} className="px-space pt-space" />
        </MarkdownPreview>
      )}
      <Popover open={Boolean(lockedTap && locked)} onOpenChange={open => { if (!open) setLockedTap(null) }}>
        {lockedTap && <PopoverAnchor className="fixed size-0" style={{ left: lockedTap.x, top: lockedTap.y }} />}
        <PopoverContent side="top" className="flex w-56 flex-col gap-space-xs" onOpenAutoFocus={e => e.preventDefault()}>
          {/* As the date picker's actions: a muted line, then the action as a full-width row */}
          <span className="px-3 pt-space-xs text-sm text-muted-foreground">This note is locked</span>
          <Button variant="warning-light" className="w-full justify-start gap-space-sm px-3" disabled={!onToggleLock} onClick={() => { setLockedTap(null); onToggleLock() }}>
            <LockOpen /> Unlock
          </Button>
        </PopoverContent>
      </Popover>
    </FilePage>
  )
}

// A note's properties with the `order` ones first, in that order (a planner's description, date, repeat), the rest as in the file
function ordered(props, order = []) {
  const first = order.map(k => props.find(p => p.key === k)).filter(Boolean)
  return [...first, ...props.filter(p => !order.includes(p.key))]
}
