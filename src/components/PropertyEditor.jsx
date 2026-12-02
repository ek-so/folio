import { useState } from 'react'
import { Check, PencilSimple, Trash, DotsSixVertical } from '@phosphor-icons/react'
import { DndContext, closestCenter } from '@dnd-kit/core'
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useDragSensors } from '../hooks/useDragSensors.js'
import { Button } from './ui/button.jsx'
import { Input } from './ui/input.jsx'
import { ListRow, ListBox } from './ui/list-row.jsx'
import InlineRename from './InlineRename.jsx'
import BottomSheet, { SheetActions } from './BottomSheet.jsx'
import ColorPicker from './ColorPicker.jsx'
import { plural } from '../lib/plural.js'
import { EmptyMessage, EMPTY } from './EmptyState.jsx'
import { cn, focusQuietly } from '@/lib/utils.js'

// The shared property editor: every value of the property `name`
// (`values`, each with its color in `colors`, a Map) in one list, a field to add a new one
// (`onAdd(value)`), and on the right of each row its color swatch, a pencil and a red trash
// (`onRemove(value)`). The swatch opens a sub popover with the colors (`ColorPicker`): choosing one recolors that
// value at once (`onEdit(from, to, color)` with the same name). The pencil turns the row into a field for
// its name (only ✓ and ✕ show on it until you accept or dismiss): Save (✓) renames that value, keeping its color, everywhere in the same scope
// (`scopeName`; `count(value)`: in how many notes); a name another value has can merge them, in that one's color.
// `onReorder(values)`: the rows drag into order (a board's: it sorts its cards by it), the whole list given in its new order.
// `replaces`: the value Add replaces on this note (a single-value property), said under the field. Save with
// nothing changed saves nothing. `unit`: what has the values ('note'; a table's 'row').
export default function PropertyEditor({ name, values, initialValue, colors, count, scopeName, replaces, onAdd, onEdit, canColor = true, onRemove, onReorder, onRename, hidden, onToggle, uniqueValues, onBack, onClose, unit = 'note' }) {
  const sensors = useDragSensors({ keyboard: true })
  const [editing, setEditing] = useState(() => initialValue === undefined ? null : { value: initialValue, name: initialValue })
  const [renaming, setRenaming] = useState(null)
  const [error, setError] = useState(null)
  const [typed, setTyped] = useState('')
  const query = typed.trim()

  function add(e) {
    e.preventDefault()
    if (!query) return
    const problem = onAdd(values.find(v => v.toLowerCase() === query.toLowerCase()) ?? query)
    if (problem) { setError(problem); return }
    setError(null) // a value that exists is chosen as it's written
    setTyped('')
  }

  function save(e) {
    e.preventDefault()
    const next = editing.name.trim()
    if (!next) return
    // Merged into another value: that one keeps its color
    const kept = values.includes(next) ? next : editing.value
    if (next !== editing.value) {
      const problem = onEdit(editing.value, next, colors.get(kept) ?? 0)
      if (problem) { setError(problem); return }
    }
    setError(null)
    setEditing(null)
  }

  const onDragEnd = ({ active, over }) => {
    if (!over || active.id === over.id) return
    const next = values.filter(v => v !== active.id)
    next.splice(values.indexOf(over.id), 0, active.id)
    onReorder(next)
  }

  return (
    // Focus goes to the sheet itself, not the field (the keyboard on a phone)
    <BottomSheet
      title={`Edit ${name}`}
      description={`Renaming or recoloring a value applies to every ${unit} that has it in ${scopeName}.`}
      onBack={onBack}
      onClose={onClose}
      onOpenAutoFocus={e => { e.preventDefault(); focusQuietly(e.currentTarget) }}
    >
      <div className="flex min-h-0 flex-1 flex-col gap-3">
        {onRename && (renaming === null
          ? <ListRow title={name} disabled trailing={
              <Button variant="ghost-quiet" size="icon-md" aria-label="Rename property" tooltip="Rename property" onClick={() => { setEditing(null); setError(null); setRenaming(name) }}><PencilSimple /></Button>
            } />
          : <InlineRename label="Property name" value={renaming} onChange={setRenaming}
              canSave={!!renaming.trim() && renaming.trim() !== name}
              onCancel={() => { setRenaming(null); setError(null) }}
              onSubmit={e => {
                e.preventDefault()
                const problem = onRename(renaming.trim())
                setError(problem)
                if (!problem) setRenaming(null)
              }} />)}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {onAdd && <form onSubmit={add} className="flex gap-space-sm">
          <Input
            value={typed}
            placeholder={`Add ${name}`}
            onChange={e => setTyped(e.target.value)}
            autoCorrect="off"
          />
          <Button type="submit" variant="success" size="icon" aria-label="Add" tooltip="Add" disabled={!query} className="shrink-0"><Check /></Button>
        </form>}
        {replaces && query && query !== replaces && <p className="-mt-space-xs px-space-xs text-xs text-muted-foreground">Adding it replaces “{replaces}” on this {unit}.</p>}
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={values} strategy={verticalListSortingStrategy}>
        <ListBox fill>
          {values.map(v => editing?.value === v ? (
            <li key={v}>
              <InlineRename
                value={editing.name} onChange={name => setEditing({ ...editing, name })}
                onSubmit={save} onCancel={() => { setEditing(null); setError(null) }}
                label={`New name for ${v}`} canSave={!!editing.name.trim()}
              >
                <p className="px-space-xs text-xs text-muted-foreground">
                  {!uniqueValues && values.some(o => o !== v && o === editing.name.trim()) ? `“${editing.name.trim()}” already exists. They become one value. ` : ''}
                  {plural(count(v), unit)} with it in {scopeName}.
                </p>
              </InlineRename>
            </li>
          ) : (
            <Row key={v} value={v} sortable={!!onReorder}>
              <ListRow
                disabled={!onToggle}
                onClick={onToggle && (() => onToggle(v))}
                icon={onToggle && (!hidden.includes(v) ? <Check /> : <span className="size-4" />)}
                title={v}
                trailing={<>
                  {onEdit && canColor && <ColorPicker label={`Color of ${v}`} color={colors.get(v) ?? 0} onChange={color => onEdit(v, v, color)} className="size-control-md" />}
                  {onEdit && <Button variant="ghost-quiet" size="icon-md" aria-label={`Edit ${v}`} tooltip="Edit" onClick={() => { setRenaming(null); setError(null); setEditing({ value: v, name: v }) }}><PencilSimple /></Button>}
                  {onRemove && <Button variant="ghost-destructive" size="icon-md" aria-label={`Remove ${v}`} tooltip="Remove" onClick={() => onRemove(v)}><Trash /></Button>}
                </>}
              />
            </Row>
          ))}
          {!values.length && <EmptyMessage size="sm" emoji={EMPTY.values}>{onAdd ? 'No values yet. Type one to add it.' : 'No values yet.'}</EmptyMessage>}
        </ListBox>
        </SortableContext>
        </DndContext>
        <SheetActions><Button variant="secondary" onClick={onClose}>Done</Button></SheetActions>
      </div>
    </BottomSheet>
  )
}

// A value's row: with `sortable` it drags (a grip before it; an accessible handle, by mouse, touch or keyboard)
function Row({ value, sortable, children }) {
  const { setNodeRef, setActivatorNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({ id: value, disabled: !sortable })
  if (!sortable) return <li>{children}</li>
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }} className={cn('flex items-center', isDragging && 'relative z-10 rounded-sm bg-secondary shadow-md')}>
      <Button ref={setActivatorNodeRef} variant="ghost-quiet" size="icon-md" className="shrink-0 cursor-grab touch-none" {...attributes} {...listeners} aria-label={`Reorder ${value}`}><DotsSixVertical /></Button>
      <div className="min-w-0 flex-1">{children}</div>
    </li>
  )
}
