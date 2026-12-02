import { Check, PencilSimple } from '@phosphor-icons/react'
import { DropdownMenuItem, DropdownMenuSub, DropdownMenuSubTrigger, DropdownMenuSubContent } from './ui/dropdown-menu.jsx'
import { Button } from './ui/button.jsx'

export default function PropertyPicker({ title, icon: Icon, disabled, choices, selected, onSelect, onEdit }) {
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger disabled={disabled}><Icon /> {title}</DropdownMenuSubTrigger>
      <DropdownMenuSubContent>
        {choices.map(({ id, label, property, disabled, fixed }) => (
          <div key={id} role="presentation" className="flex items-center gap-space-sm">
            <DropdownMenuItem className="min-w-0 flex-1" disabled={disabled} onSelect={() => onSelect(id)}>
              {id === selected ? <Check /> : <span className="size-4 shrink-0" />}
              <span className="truncate">{label}</span>
            </DropdownMenuItem>
            {property && !fixed && (
              <DropdownMenuItem asChild className="p-0" onSelect={() => onEdit(property)}>
                <Button variant="ghost-quiet" size="icon-md" aria-label={`Edit property ${property}`} tooltip="Edit property">
                  <PencilSimple />
                </Button>
              </DropdownMenuItem>
            )}
          </div>
        ))}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  )
}
