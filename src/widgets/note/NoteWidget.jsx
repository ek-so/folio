import { useContext, useEffect, useRef, useState } from 'react'
import { ArrowsLeftRight, ArrowsVertical, CaretUp, CaretDown, ArrowCounterClockwise } from '@phosphor-icons/react'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu.jsx'
import { Button } from '@/components/ui/button.jsx'
import { Label } from '@/components/ui/label.jsx'
import BottomSheet from '@/components/BottomSheet.jsx'
import { EmojiSubmenu } from '@/components/EmojiPicker.jsx'
import ResizeHandle from '@/components/ResizeHandle.jsx'
import RenameModal from '@/components/RenameModal.jsx'
import { ItemActionsContext } from '@/components/ItemMenu.jsx'
import { fileItem } from '@/lib/folderNotes.js'
import MarkdownPreview, { DOUBLE_TAP_MS, OWN_CLICKS } from '@/components/MarkdownPreview.jsx'
import PropertyBadges from '@/components/PropertyBadges.jsx'
import { frontMatter, withValue } from '@/lib/frontmatter.js'
import { notePropertyActions } from '@/lib/noteProperties.js'
import WidgetFrame from '@/components/WidgetFrame.jsx'
import { useReadOnly } from '@/hooks/useRoles.js'
import { EmptyMessage } from '@/components/EmptyState.jsx'
import { useOverflows } from '@/hooks/useOverflows.js'
import { useIsDesktop } from '@/hooks/useIsDesktop.js'
import { clampSize, NOTE_HEIGHT } from '@/lib/resize.js'
import { editNote } from '@/lib/changes.js'
import { cn, isPortaled, DASHED } from '@/lib/utils.js'
import { PinPicker } from '../pinned/PinnedSetup.jsx'
import { noteSettings, noteWrite, notePath, noteWidgetTitle } from './note.js'

// The Note widget (note.js): the note's title, and its ⋯ (Select
// note…, on a phone Edit height…, Emoji and Rename: the note's own, as in its file's ⋯: Rename asks for its Title and
// File name, RenameModal; Move to view, Remove widget) on top, then one card with the note's markdown as a preview (MarkdownPreview; without
// the heading its title comes from, as that's the widget's title), its `height` tall even when the note is shorter: what doesn't fit fades out
// at the bottom. On desktop its bottom edge is dragged to change that (ResizeHandle; double click: the default); on a
// phone Edit height… steps it by its arrows. Saved when let go, in its settings. Its links, checkboxes and badges work as in the note; any other tap opens
// the note, a double tap opens it in the editor at the tapped word (`editFile`). A gone note's card is dashed: a tap
// picks another.
export default function NoteWidget({ id, services, onRemove }) {
  const file = services.config.read(notePath(id))
  const settings = noteSettings(services.config.read, id)
  const canEdit = services.canEdit && !!settings
  const [picking, setPicking] = useState(false)
  const [sizing, setSizing] = useState(false) // Edit height… is open
  const [renaming, setRenaming] = useState(false) // the note's Rename is open
  const itemActions = useContext(ItemActionsContext)
  const found = !!settings && services.files.includes(settings.path)
  const [dragged, setDragged] = useState(null) // the height while its edge is dragged
  const isDesktop = useIsDesktop()
  const readOnly = useReadOnly() // a reader (lib/roles.js): the note only
  const save = next => services.update(noteWrite(services.config, id, next))
  const pick = (path, first = ch => ch) => { setPicking(false); services.update(ch => noteWrite(services.config, id, { ...settings, path })(first(ch))) }
  const resize = (px, done = true) => {
    const height = clampSize(px, NOTE_HEIGHT)
    if (!done) return setDragged(height)
    setDragged(null)
    if (height !== settings.height) save({ ...settings, height })
  }

  const menu = close => !readOnly && <>
    <DropdownMenuItem disabled={!canEdit} onSelect={() => setPicking(true)}><ArrowsLeftRight /> Select note…</DropdownMenuItem>
    {!isDesktop && <DropdownMenuItem disabled={!canEdit} onSelect={() => setSizing(true)}><ArrowsVertical /> Edit height…</DropdownMenuItem>}
    {found && <EmojiSubmenu path={settings.path} onDone={close} />}
  </>

  return <>
    <WidgetFrame
      onRename={found ? () => setRenaming(true) : null}
      title={noteWidgetTitle(settings, services.notes)} subtitle={settings?.path.replace(/\.md$/, '')}
      noun="Note widget" menu={menu} onRemove={onRemove} canEdit={services.canEdit}
      ready={file.ready} readable={!!settings}
    >{() => (
      <div className="relative">
        <NotePreviewCard path={settings.path} height={dragged ?? settings.height} services={services} onReplace={canEdit ? () => setPicking(true) : null} />
        {isDesktop && canEdit && <ResizeHandle edge="bottom" label="Resize note" size={dragged ?? settings.height} limits={NOTE_HEIGHT} onResize={resize} />}
      </div>
    )}</WidgetFrame>
    {picking && <PinPicker services={services} withFolders={false} title="Select note" onPick={pick} onClose={() => setPicking(false)} />}
    {renaming && found && (
      <RenameModal
        item={fileItem(settings.path)}
        onRename={(name, title) => { const error = itemActions.onRename(fileItem(settings.path), name, title); if (!error) setRenaming(false); return error }}
        onClose={() => setRenaming(false)}
      />
    )}
    {sizing && settings && <HeightSheet height={settings.height} onSave={height => { setSizing(false); resize(height) }} onClose={() => setSizing(false)} />}
  </>
}

// The note's card. A tap waits for a second one before opening the note, so a double tap only edits it
function NotePreviewCard({ path, height, services, onReplace }) {
  const [el, setEl] = useState(null)
  const overflows = useOverflows(el)
  const timer = useRef(null) // a first tap's, opening the note unless a second comes
  const edited = useRef(false) // the preview took this tap as a double tap
  useEffect(() => () => clearTimeout(timer.current), [])
  const found = services.files.includes(path)
  const text = services.notes[path]
  const readOnly = useReadOnly()
  const locked = !services.canEdit || services.locked(path)
  const props = text === undefined ? [] : frontMatter(text)?.props ?? []
  const editPaths = (paths, edit, first = ch => ch) => services.update(ch => paths.reduce(
    (next, path) => editNote(next, services.remoteFiles, path, edit, services.remoteText), first(ch)))
  const propertyActions = props.length > 0 && notePropertyActions({
    notes: services.notes, path, text, scope: services.scopeFor(path), tagColors: services.tagColors,
    locked, isLocked: services.locked, edit: editPaths,
  })

  const edit = (offset = 0) => {
    clearTimeout(timer.current)
    timer.current = null
    edited.current = true
    services.editFile(path, offset)
  }
  const onClick = e => {
    if (isPortaled(e)) return
    if (edited.current) { edited.current = false; return }
    if (!found) return onReplace?.()
    if (e.target.closest(`${OWN_CLICKS}, input, button`)) return
    if (timer.current && !readOnly) return edit(text?.length ?? 0) // a second tap the preview didn't count (under a short note, or too far from the first): from its end
    timer.current = setTimeout(() => { timer.current = null; services.openFile(path) }, DOUBLE_TAP_MS)
  }

  return (
    <div
      ref={setEl}
      role="button"
      tabIndex={0}
      onKeyDown={e => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); if (found) services.openFile(path); else onReplace?.() } }}
      onClick={onClick}
      style={{ height }}
      className={cn('relative cursor-pointer overflow-hidden rounded-lg border border-border bg-card outline-none hover-lift focus-visible:ring-1 focus-visible:ring-ring', !found && DASHED)}
    >
      {!found ? (
        <EmptyMessage>This note is gone.{onReplace ? ' Tap to select another.' : ''}</EmptyMessage>
      ) : text === undefined ? (
        <EmptyMessage>This note isn't saved on this device yet.</EmptyMessage>
      ) : (
        <MarkdownPreview
          content={text} path={path} files={services.entries} hideTitle
          onDoubleTap={readOnly ? undefined : edit}
          onChange={locked ? undefined : next => services.update(ch => editNote(ch, services.remoteFiles, path, () => next, services.remoteText))}
          onOpenFile={services.openFile} onNavigate={services.openFolder}
        >
          {props.length > 0 && <PropertyBadges
            props={props} path={path} files={services.entries} withReminders title="Properties" className="px-space pt-space"
            onChange={locked ? undefined : (key, value) => editPaths([path], note => withValue(note, key, value))}
            {...propertyActions}
          />}
        </MarkdownPreview>
      )}
      {overflows && <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-card to-transparent" />}
    </div>
  )
}

// Edit height…: the card's height, in pixels, shown as a number (not a field) changed only by its arrows, a step
// (NOTE_HEIGHT's) at a time: ↓ is off at the least, ↑ at the most. Use the default height puts back NOTE_HEIGHT's default
function HeightSheet({ height, onSave, onClose }) {
  const [value, setValue] = useState(height)
  const { min, max, step } = NOTE_HEIGHT
  return (
    <BottomSheet title="Edit height" onClose={onClose}>
      <form onSubmit={e => { e.preventDefault(); onSave(value) }} className="flex flex-col gap-3">
        <div className="flex flex-col gap-1.5">
          <Label id="note-height">Height</Label>
          <div className="flex items-center gap-space-sm">
            <output aria-labelledby="note-height" aria-live="polite" className="min-w-0 flex-1 text-base tabular-nums">{value} px</output>
            <Button type="button" variant="ghost-outline" size="icon" aria-label="Lower" tooltip="Lower" disabled={value <= min} onClick={() => setValue(clampSize(value - step, NOTE_HEIGHT))}><CaretDown /></Button>
            <Button type="button" variant="ghost-outline" size="icon" aria-label="Higher" tooltip="Higher" disabled={value >= max} onClick={() => setValue(clampSize(value + step, NOTE_HEIGHT))}><CaretUp /></Button>
            <Button type="button" variant="ghost-outline" size="icon" aria-label="Use the default height" tooltip="Use the default height" disabled={value === NOTE_HEIGHT.default} onClick={() => setValue(NOTE_HEIGHT.default)}><ArrowCounterClockwise /></Button>
          </div>
          <p className="text-muted-foreground text-xs">From {min} to {max} px, {step} at a time. The default is {NOTE_HEIGHT.default}.</p>
        </div>
        <div className="flex justify-end gap-space-sm">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={value === height}>Save</Button>
        </div>
      </form>
    </BottomSheet>
  )
}
