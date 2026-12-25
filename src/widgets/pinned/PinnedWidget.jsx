import { Button } from '@/components/ui/button.jsx'
import { useMemo, useState } from 'react'
import { Plus, ListBullets } from '@phosphor-icons/react'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu.jsx'
import ConfirmModal from '@/components/ConfirmModal.jsx'
import EditListModal from '@/components/EditListModal.jsx'
import FileIcon from '@/components/FileIcon.jsx'
import NoteCard, { ownListeners, cardClick } from '@/components/NoteCard.jsx'
import { DndContext, closestCenter } from '@dnd-kit/core'
import { SortableContext, useSortable, rectSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useDragSensors } from '@/hooks/useDragSensors.js'
import { useGridColumns } from '@/hooks/useGridColumns.js'
import { cn, own, isPortaled, DASHED } from '@/lib/utils.js'
import { displayName, itemsIn, parentOf } from '@/lib/files.js'
import { fileItem } from '@/lib/folderNotes.js'
import { plural } from '@/lib/plural.js'
import { parsePinned, settingsOf, settingsWrite, addedItem, removedItem, replacedItem, reorderedItem, isPinnedFolder } from './pinned.js'
import { PinPicker } from './PinnedSetup.jsx'
import WidgetFrame from '@/components/WidgetFrame.jsx'
import ItemMenu from '@/components/ItemMenu.jsx'
import { useReadOnly } from '@/hooks/useRoles.js'
import { EmptyMessage, EMPTY } from '@/components/EmptyState.jsx'

// The Pinned widget (pinned.js): "Pinned" and its ⋯ (Pin note or folder…, Edit pinned…: order them and take them out,
// Remove widget) on top, then a card for each pinned note or folder, in a grid like a planner day's (as many columns as
// fit, each at least 16rem; with more than one column all its cards one height, the tallest's; in one, as on a phone, each its own). Every card shows its icon (FileIcon: its emoji, else a note's or folder's
// icon); a note's is a board's card (NoteCard: title and description), a folder's has its name and how many items it holds
// where a description sits. A tap opens the note or folder; a card is dragged
// into another's place (when the widget can be saved). Its ⋯ is its file's or folder's (ItemMenu: Open in File manager, the core),
// with Remove from widget (confirmed; the note or folder stays) in place of Remove; one that's gone has only that. One that's gone is dashed: a tap picks another in its place.
export default function PinnedWidget({ id, services, onRemove }) {
  const file = settingsOf(services.config.read, id)
  const settings = file.ready && file.text !== undefined ? parsePinned(file.text) : null
  const sources = settings?.items.map(({ path }) => isPinnedFolder(path) ? path : parentOf(path) || services.repoName)
  const canEdit = services.canEdit && !!settings
  const change = next => ch => settingsWrite(services.config, id, next)(ch)
  const readOnly = useReadOnly() // a reader (lib/roles.js): the cards only
  const save = next => services.update(change(next))
  const [adding, setAdding] = useState(false)
  const [listing, setListing] = useState(false) // Edit pinned is open
  const [removing, setRemoving] = useState(null) // the index of the item whose removal is being confirmed
  const sensors = useDragSensors()
  const [grid, setGrid] = useState(null)
  const columns = useGridColumns(grid) // one height for all cards only where they sit side by side
  const files = useMemo(() => Object.fromEntries(services.files.map(f => [f, true])), [services.files]) // as card links want them
  const folders = useMemo(() => new Set(services.folders), [services.folders])

  // A card dropped on another takes its place
  const onDragEnd = ({ active, over }) => {
    const paths = settings.items.map(n => n.path)
    const from = paths.indexOf(active.id)
    const to = over ? paths.indexOf(over.id) : -1
    if (from >= 0 && to >= 0 && from !== to) save(reorderedItem(settings, from, to))
  }

  // Only when its settings are read (WidgetFrame shows the other states)
  const body = () => !settings.items.length ? <EmptyMessage emoji={EMPTY.pinned}>Nothing pinned yet.</EmptyMessage>
    : (
      <DndContext sensors={canEdit ? sensors : []} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <div ref={setGrid} className={cn('grid grid-cols-[repeat(auto-fill,minmax(min(100%,16rem),1fr))] gap-space-sm', columns > 1 && 'auto-rows-fr')}>
          <SortableContext items={settings.items.map(n => n.path)} strategy={rectSortingStrategy}>
            {settings.items.map((entry, i) => (
              <PinnedCard
                key={entry.path} path={entry.path} services={services} files={files} canMove={canEdit}
                dir={isPinnedFolder(entry.path)} found={isPinnedFolder(entry.path) ? folders.has(entry.path) : !!files[entry.path]}
                onTakeOut={canEdit ? () => setRemoving(i) : null}
                onReplace={canEdit ? (to, first = ch => ch) => services.update(ch => change(replacedItem(settings, entry.path, to))(first(ch))) : null}
              />
            ))}
          </SortableContext>
        </div>
      </DndContext>
    )

  const menu = !readOnly && <>
    <DropdownMenuItem disabled={!canEdit} onSelect={() => setAdding(true)}><Plus /> Pin note or folder…</DropdownMenuItem>
    <DropdownMenuItem disabled={!canEdit || !settings.items.length} onSelect={() => setListing(true)}><ListBullets /> Edit pinned…</DropdownMenuItem>
  </>

  // Its dialogs sit beside its frame
  return <>
    <WidgetFrame
      controls={!readOnly && <Button variant="ghost" size="icon" aria-label="Pin note or folder" tooltip="Pin note or folder" disabled={!canEdit} onClick={() => setAdding(true)}><Plus /></Button>}
      title="Pinned" subtitle={sources?.length ? [...new Set(sources)].join(', ') : undefined} noun="Pinned widget" menu={menu} onRemove={onRemove} canEdit={services.canEdit}
      ready={file.ready} readable={!!settings}
    >{body}</WidgetFrame>
    {adding && (
      <PinPicker
        services={services}
        onPick={(path, first = ch => ch) => {
          setAdding(false)
          services.update(ch => change(addedItem(settings, path))(first(ch)))
        }}
        onClose={() => setAdding(false)}
      />
    )}
    {listing && settings && (
      <EditListModal
        title="Edit pinned"
        description="Drag them into order. Taking one out keeps the note or folder."
        items={settings.items.map(n => ({ id: n.path, icon: <FileIcon path={n.path} dir={isPinnedFolder(n.path)} />, title: displayName(n.path) }))}
        onMove={(from, to) => save(reorderedItem(settings, from, to))}
        onRemove={item => setRemoving(settings.items.findIndex(n => n.path === item.id))}
        empty={{ emoji: EMPTY.pinned, text: 'Nothing pinned' }}
        onClose={() => setListing(false)}
      />
    )}
    {removing !== null && settings?.items[removing] && (
      <ConfirmModal
        title={`Remove “${displayName(settings.items[removing].path)}” from this widget?`}
        description={`The ${isPinnedFolder(settings.items[removing].path) ? 'folder' : 'note'} itself stays.`}
        onConfirm={() => { save(removedItem(settings, removing)); setRemoving(null) }}
        onClose={() => setRemoving(null)}
      />
    )}
  </>
}

// One pinned note's or folder's card (`dir`: a folder), dragged into another's place (`canMove`). `found`: it's in the
// repo; a gone one is dashed, and a tap picks another in its place (`onReplace(path, first)`; null when it can't be saved).
// `onTakeOut` (null: it can't be) asks to remove it from the widget
function PinnedCard({ path, dir, found, services, files, canMove, onTakeOut, onReplace }) {
  const { setNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({ id: path, disabled: !canMove })
  const [replacing, setReplacing] = useState(false)
  const item = dir ? { path, name: path.split('/').pop(), type: 'dir' } : fileItem(path)
  // A note's card opens the note (or a link in its description what that points to), a folder's the folder
  const open = !found ? () => { if (onReplace) setReplacing(true) }
    : dir ? e => { if (!isPortaled(e)) services.openFolder(path) }
    : cardClick(path, files, services.openFile, services.openFolder)
  const menu = (
    <div className="contents" {...own}>
      <ItemMenu
        item={found ? item : null} inList hoverReveal label={`Actions for ${displayName(path)}`}
        remove={{ label: 'Remove from widget', onSelect: onTakeOut }}
      />
      {replacing && (
        <PinPicker title={`Select ${dir ? 'folder' : 'note'}`} services={services} onPick={(to, first) => { setReplacing(false); onReplace(to, first) }} onClose={() => setReplacing(false)} />
      )}
    </div>
  )
  const location = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : services.repoName // the folder it's in
  const detail = !found ? `This ${dir ? 'folder' : 'note'} is gone.${onReplace ? ' Tap to select another.' : ''}`
    : dir ? plural(itemsIn(path, services.files, services.folders), 'item') : undefined
  return (
    <NoteCard
      ref={setNodeRef}
      path={path} text={dir || !found ? undefined : services.notes[path]} files={files} menu={menu} detail={detail} progress="open"
      dir={dir}
      location={location}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(!found && DASHED, isDragging && 'opacity-40')}
      onClick={open}
      {...attributes} aria-disabled={undefined} {...ownListeners(listeners)}
    />
  )
}
