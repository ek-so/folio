import { useEffect, useLayoutEffect } from 'react'
import { useDraggable, useDroppable } from '@dnd-kit/core'
import { DotsSix, DotsSixVertical } from '@phosphor-icons/react'

// The drag handle of a list item or a block in the note preview, rendered into its `.list-grip` spot (always shown, in the
// text column before the item's marker) or `.block-grip` spot (in the note's left gutter, shown on hover with a mouse):
// App.css, MarkdownPreview. Held 0.25s on touch, then dragged. The item itself (the spot's parent, an <li> or a block,
// HTML the preview rendered) stays in place, faded, while a copy of it follows the pointer up and down (MarkdownPreview's
// DragOverlay), and is what an item or block of the same kind can be dropped on: `drop` ('before' | 'after') marks it as
// the one being dropped next to, with a line in the gap on that side. Dragging it never pulls to refresh (`data-no-pull`).
// `item`: what it drags when that isn't the spot's parent (a table row's grip sits in its first cell: the row, <tr>; a
// column's its header cell). `marked`: the elements faded and marked when that isn't the item alone (a column's cells).
// `sideways`: it moves left and right (a column), and its dots lie flat.
export default function ListGrip({ spot, id, drop, item = spot.parentElement, marked = [item], sideways }) {
  const { setNodeRef: setDragRef, setActivatorNodeRef, attributes, listeners, isDragging } = useDraggable({ id, data: { item } })
  const { setNodeRef: setDropRef } = useDroppable({ id })
  useEffect(() => { setDragRef(item); setDropRef(item) }, [item, setDragRef, setDropRef])
  useLayoutEffect(() => {
    for (const el of marked) {
      el.classList.toggle('list-dragging', isDragging)
      el.classList.toggle('list-drop-before', drop === 'before')
      el.classList.toggle('list-drop-after', drop === 'after')
    }
  }, [item, marked.length, isDragging, drop])
  const Dots = sideways ? DotsSix : DotsSixVertical
  return (
    <span ref={setActivatorNodeRef} aria-label="Drag to move" data-no-pull className="flex size-full cursor-grab touch-manipulation items-center justify-center rounded-sm text-foreground/60 hover:bg-secondary hover:text-foreground" {...attributes} {...listeners}>
      <Dots className="size-4" />
    </span>
  )
}
