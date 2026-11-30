import { useState } from 'react'
import { Flag, Check, Plus } from '@phosphor-icons/react'
import { Button } from './ui/button.jsx'
import { Input } from './ui/input.jsx'
import { DropdownMenuItem, DropdownMenuSub, DropdownMenuSubTrigger, DropdownMenuSubContent, DropdownMenuSeparator } from './ui/dropdown-menu.jsx'

// "Flag as" submenu of a note item's ⋯ (to its right): the tags this note uses (`tags`, Important first), the item's own
// (`current`) ticked, and a field to add a new one. Choosing one calls `onSelect(tag)`: the item opens with it, in place of
// any it had; choosing its own takes it off. The field stops keys reaching the menu, whose typeahead would take them.
export default function TagSubmenu({ tags, current, onSelect }) {
  const [name, setName] = useState('')
  const add = () => { if (name.trim()) { onSelect(name.trim()); setName('') } }
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger><Flag /> Flag as</DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="w-56">
        {tags.map(t => (
          <DropdownMenuItem key={t} onSelect={() => onSelect(t)}>
            {t === current ? <Check /> : <span className="size-4" />} {t}
          </DropdownMenuItem>
        ))}
        {tags.length > 0 && <DropdownMenuSeparator />}
        <div className="flex gap-space-sm p-space-xs" onKeyDown={e => { e.stopPropagation(); if (e.key === 'Enter') add() }}>
          <Input value={name} onChange={e => setName(e.target.value)} placeholder="New tag…" aria-label="New tag" />
          <Button variant="success-light" size="icon" aria-label="Add tag" disabled={!name.trim()} onClick={add}><Plus /></Button>
        </div>
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  )
}
