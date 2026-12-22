import { ChartDonut } from '@phosphor-icons/react'
import { Checkbox } from './ui/checkbox.jsx'
import { DropdownMenuItem, DropdownMenuSub, DropdownMenuSubTrigger, DropdownMenuSubContent } from './ui/dropdown-menu.jsx'

// "Show count" submenu of a table's ⋯ in the note preview: its `columns` ([{ name }]), the ones its count line counts
// (`counted`, names) ticked. The line shows while any is. A tap ticks or unticks one, `onChange(names)`, and the menu stays open.
export default function CountSubmenu({ columns, counted, onChange }) {
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger><ChartDonut /> Show count</DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="max-w-72">
        {columns.map(({ name }, i) => {
          const on = counted.includes(name)
          return (
            <DropdownMenuItem key={i} role="menuitemcheckbox" aria-checked={on} onSelect={e => { e.preventDefault(); onChange(on ? counted.filter(n => n !== name) : [...counted, name]) }}>
              <Checkbox checked={on} /> <span className="truncate">{name || `Column ${i + 1}`}</span>
            </DropdownMenuItem>
          )
        })}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  )
}
