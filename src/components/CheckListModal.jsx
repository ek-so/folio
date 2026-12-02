import { FolderOpen, Trash, PencilSimple } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button.jsx'
import { ListRow, ListBox } from '@/components/ui/list-row.jsx'
import { Checkbox } from '@/components/ui/checkbox.jsx'
import BottomSheet, { SheetActions } from '@/components/BottomSheet.jsx'
import AddNameField from '@/components/AddNameField.jsx'
import { EmptyMessage } from './EmptyState.jsx'
import { focusQuietly } from '@/lib/utils.js'

// A sheet of names to tick (a board's columns to show, the properties its cards show):
// `items` in the order listed (`locked`: names listed first, ticked and not to be changed, like a planner's date or a
// board's status; `lockedDescription`: a muted line under each, why), `selected` the ticked ones; ticking calls
// `onChange(selected)`, in the order they were ticked. `addLabel` and `onAdd(name)`:
// a field to add a name (returns an error message, or null). At the end of each
// row: `onOpen(item)` a folder button (`openLabel` its label), `onEdit(item)` a pencil,
// and `onDelete(item)` a trash button (confirmed by the caller). `empty`:
// the text when there's nothing to list.
export default function CheckListModal({ title, description, items, locked = [], lockedDescription, selected, onChange, addLabel, onAdd, onOpen, openLabel, onEdit, onDelete, empty, onClose }) {
  const toggle = item => onChange(selected.includes(item) ? selected.filter(k => k !== item) : [...selected, item])

  return (
    // Focus goes to the sheet itself, not its first row, so no row opens lit up
    <BottomSheet title={title} description={description} onClose={onClose} onOpenAutoFocus={e => { e.preventDefault(); focusQuietly(e.currentTarget) }}>
      <div className="flex min-h-0 flex-1 flex-col gap-3">
        <ListBox fill>
          {locked.map(item => (
            <li key={item}>
              <ListRow icon={<Checkbox checked disabled />} title={item} description={lockedDescription} disabled />
            </li>
          ))}
          {items.map(item => (
            <li key={item}>
              <ListRow
                icon={<Checkbox checked={selected.includes(item)} />}
                title={item}
                onClick={() => toggle(item)}
                trailing={(onOpen || onEdit || onDelete) && <>
                  {onOpen && (
                    <Button variant="ghost-quiet" size="icon-md" aria-label={`${openLabel} ${item}`} tooltip={openLabel} onClick={() => onOpen(item)}>
                      <FolderOpen />
                    </Button>
                  )}
                  {onEdit && (
                    <Button variant="ghost-quiet" size="icon-md" aria-label={`Edit property ${item}`} tooltip="Edit property" onClick={() => onEdit(item)}>
                      <PencilSimple />
                    </Button>
                  )}
                  {onDelete && (
                    <Button variant="ghost-destructive" size="icon-md" aria-label={`Remove ${item}`} tooltip="Remove" onClick={() => onDelete(item)}>
                      <Trash />
                    </Button>
                  )}
                </>}
              />
            </li>
          ))}
          {!items.length && <EmptyMessage size="sm" emoji={empty.emoji}>{empty.text}</EmptyMessage>}
        </ListBox>
        {onAdd && <AddNameField label={addLabel} onAdd={onAdd} />}
        <SheetActions>
          <Button onClick={onClose}>Done</Button>
        </SheetActions>
      </div>
    </BottomSheet>
  )
}
