import { Check, PencilSimple } from '@phosphor-icons/react'
import BottomSheet from './BottomSheet.jsx'
import { Button } from './ui/button.jsx'
import { ListBox, ListRow } from './ui/list-row.jsx'

export default function PropertyPicker({ title, choices, selected, onSelect, onEdit, onClose }) {
  return (
    <BottomSheet title={title} onClose={onClose}>
      <ListBox fill>
        {choices.map(({ id, label, property, disabled, fixed }) => (
          <li key={id}>
            <ListRow
              title={label}
              active={id === selected}
              icon={id === selected ? <Check /> : <span className="size-4" />}
              disabled={disabled}
              onClick={() => onSelect(id)}
              trailing={property && (
                <Button variant="ghost-quiet" size="icon-md" disabled={fixed} aria-label={`Edit property ${property}`} tooltip="Edit property" onClick={() => onEdit(property)}>
                  <PencilSimple />
                </Button>
              )}
            />
          </li>
        ))}
      </ListBox>
    </BottomSheet>
  )
}
