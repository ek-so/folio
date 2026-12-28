import { useEffect, useRef, useState } from 'react'
import { DndContext, DragOverlay, MeasuringStrategy, closestCenter, pointerWithin, useDroppable } from '@dnd-kit/core'
import { toast } from 'sonner'
import { useDragSensors } from '@/hooks/useDragSensors.js'
import LinkTile from './LinkTile.jsx'
import MoveLinkSheet from './MoveLinkSheet.jsx'
import { unavailableNote } from './DestinationList.jsx'
import { dropTarget } from './linksCollection.js'
import { moveLink, reorderLink } from './moveLink.js'

const OPEN_MS = 600 // how long a card is held over a closed folder before it opens

// A folder that opens during a drag moves what's under it, so the targets are measured again as the pointer moves
const MEASURING = { droppable: { strategy: MeasuringStrategy.Always, frequency: 100 } }

function collide(args) {
  const { from } = args.active.data.current
  const isCard = container => !!container.data.current.link
  const hits = pointerWithin({ ...args, droppableContainers: args.droppableContainers.filter(c => !isCard(c)) })
  const target = dropTarget(hits.map(hit => hit.data.droppableContainer.data.current), from)
  // In its own note, a card takes the place of the one it's nearest to
  if (target?.path === from) return closestCenter({ ...args, droppableContainers: args.droppableContainers.filter(c => isCard(c) && c.data.current.from === from) })
  return target ? hits.filter(hit => hit.data.droppableContainer.data.current === target) : []
}

// Dragging a collection's link cards (@dnd-kit) onto a note, which moves the link there, or onto a folder, which asks for
// the note in it (a link lives in a note): Move link, showing that folder. Among the cards of its own note it takes another's
// place, the others making room, and its line or list item moves there in the note (`reorderLink`). A closed folder opens while a card is held over
// it and closes again after the drag: `children(opened)` gets the paths of those
export default function LinkDrag({ services, folder, children }) {
  const sensors = useDragSensors()
  const [link, setLink] = useState(null) // the one being dragged
  const [asking, setAsking] = useState(null) // { link, into } while Move link is open for a folder
  const [opened, setOpened] = useState(() => new Set())
  const timer = useRef(null)
  const stopTimer = () => clearTimeout(timer.current)
  useEffect(() => stopTimer, [])

  function onDragOver({ over }) {
    stopTimer()
    const target = over?.data.current
    if (target?.kind === 'folder') timer.current = setTimeout(() => setOpened(prev => new Set(prev).add(target.path)), OPEN_MS)
  }
  function end() {
    stopTimer()
    setLink(null)
    setOpened(new Set())
  }
  function onDragEnd({ active, over }) {
    end()
    const target = over?.data.current
    if (!target) return
    const { link, from } = active.data.current
    if (target.link) {
      if (over.id === active.id) return
      const error = reorderLink(services, from, link.href, target.link.href, target.sortable.index > active.data.current.sortable.index)
      if (error) toast.error(error)
      return
    }
    if (target.kind === 'folder') return setAsking({ link, into: target.path })
    const error = moveLink(services, from, link.href, target)
    if (error) toast.error(error)
  }

  return (
    <DndContext
      sensors={sensors} collisionDetection={collide} measuring={MEASURING}
      onDragStart={({ active }) => setLink(active.data.current.link)} onDragOver={onDragOver} onDragEnd={onDragEnd} onDragCancel={end}
    >
      {children(opened)}
      <DragOverlay dropAnimation={null}>
        {link && <LinkTile link={link} folder={folder} services={services} className="rotate-2 border-lift-edge shadow-lg" />}
      </DragOverlay>
      {asking && <MoveLinkSheet services={services} folder={folder} link={asking.link} into={asking.into} onClose={() => setAsking(null)} />}
    </DndContext>
  )
}

// A note's tray (`kind` 'file') or a folder's section ('folder') as somewhere to drop a card. `over`: a card let go now
// lands in it (not for a note that can't be written to; dropping there says why)
export function useLinkDrop(kind, path, services) {
  const { setNodeRef, isOver } = useDroppable({ id: `${kind}:${path}`, data: { kind, path } })
  return { setNodeRef, over: isOver && (kind === 'folder' || !unavailableNote(services, path)) }
}
export const DROP_OVER = 'bg-primary/10 ring-1 ring-primary/40' // as a folder files are dropped on in File manager
