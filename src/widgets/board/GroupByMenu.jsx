import { Rows, DotsSixVertical, Trash, Check } from '@phosphor-icons/react'
import { DndContext, closestCenter } from '@dnd-kit/core'
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { DropdownMenuItem, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubTrigger, DropdownMenuSubContent } from '@/components/ui/dropdown-menu.jsx'
import { Button } from '@/components/ui/button.jsx'
import { Checkbox } from '@/components/ui/checkbox.jsx'
import { ListRow } from '@/components/ui/list-row.jsx'
import AddNameField from '@/components/AddNameField.jsx'
import { useDragSensors } from '@/hooks/useDragSensors.js'
import { cn } from '@/lib/utils.js'

// A board's Group by, a sub menu of its ⋯ menu: the notes' properties (the current one ticked; picking one regroups the
// board; a new property is added in Properties first), then the columns of that property: drag one into place, tick it to
// show it, trash it (`onDelete(name)`, confirmed by the caller), and a field to add one. Custom, since no shared
// component lists reorderable, tickable rows inside a menu (`EditListModal` and `CheckListModal` are sheets).
export default function GroupByMenu({ board, data, act, disabled, onDelete }) {
  const sensors = useDragSensors()
  const names = data?.columns.map(c => c.name) ?? []
  const onDragEnd = ({ active, over }) => {
    if (over && active.id !== over.id) act.moveColumn(active.id, names.indexOf(over.id))
  }
  const toggle = name => {
    const shown = names.filter(n => !board.hidden.includes(n))
    act.showColumns(shown.includes(name) ? shown.filter(n => n !== name) : [...shown, name])
  }
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger disabled={disabled}><Rows /> Group by</DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="w-72">
        {act.groupKeys().map(k => (
          <DropdownMenuItem key={k} disabled={k === board.group} onSelect={() => act.groupBy(k)}>
            {k === board.group ? <Check /> : <span className="size-4" />} {k}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={names} strategy={verticalListSortingStrategy}>
            <ul>
              {names.map(name => <Column key={name} name={name} shown={!board.hidden.includes(name)} onToggle={() => toggle(name)} onDelete={onDelete} />)}
            </ul>
          </SortableContext>
        </DndContext>
        {/* The menu's typeahead and arrow keys must not take the field's keys */}
        <div className="p-space-sm" onKeyDown={e => e.stopPropagation()}>
          <AddNameField label="New column" onAdd={act.addColumn} />
        </div>
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  )
}

// One column: grip, tick (shown) and name; the row drags, its trash removes (a menu item, so the menu closes first)
function Column({ name, shown, onToggle, onDelete }) {
  const { setNodeRef, listeners, transform, transition, isDragging } = useSortable({ id: name })
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }} className={cn(isDragging && 'relative z-10')}>
      <ListRow
        leading={<DotsSixVertical className="ml-space-sm size-4 shrink-0 text-foreground/60" />}
        icon={<Checkbox checked={shown} />}
        title={name}
        onClick={onToggle}
        className={cn('cursor-grab touch-manipulation select-none [-webkit-touch-callout:none] [&_button]:cursor-grab', isDragging && 'bg-secondary shadow-md')}
        rowProps={listeners}
        trailing={
          <DropdownMenuItem asChild onSelect={() => onDelete(name)}>
            <Button variant="ghost-destructive" size="icon-md" aria-label={`Remove ${name}`} tooltip="Remove" onPointerDown={e => e.stopPropagation()}>
              <Trash />
            </Button>
          </DropdownMenuItem>
        }
      />
    </li>
  )
}
