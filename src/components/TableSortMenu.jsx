import { Check, SortAscending, SortDescending } from '@phosphor-icons/react'
import { DropdownMenuItem, DropdownMenuSub, DropdownMenuSubTrigger, DropdownMenuSubContent, DropdownMenuSeparator } from './ui/dropdown-menu.jsx'
import { SORT_LABELS } from '../lib/tables.js'

// "Sort by" submenu of a table's ⋯ (BlockMenu): Manual (the rows' order in the note), then every column (`columns`:
// [{ name, type }]), the current one ticked (`sort`: { col, dir } or null); under them, while a column sorts, its
// type's two directions (A–Z / Z–A, 1–9 / 9–1, Oldest / Newest, Open / Done first). Picking a column keeps the
// direction, ascending at first; `onSort({ col, dir } | null)`.
export default function TableSortMenu({ columns, sort, onSort }) {
  const tick = on => on ? <Check /> : <span className="size-4 shrink-0" />
  const current = sort && columns[sort.col]
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger><SortAscending /> Sort by</DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="w-56">
        <DropdownMenuItem onSelect={() => onSort(null)}>{tick(!current)} Manual</DropdownMenuItem>
        {columns.map((c, i) => (
          <DropdownMenuItem key={i} onSelect={() => onSort({ col: i, dir: sort?.dir ?? 'asc' })}>
            {tick(current && sort.col === i)} <span className="truncate">{c.name || `Column ${i + 1}`}</span>
          </DropdownMenuItem>
        ))}
        {current && <>
          <DropdownMenuSeparator />
          {[['asc', SortAscending], ['desc', SortDescending]].map(([dir, Icon], k) => (
            <DropdownMenuItem key={dir} onSelect={() => onSort({ col: sort.col, dir })}>
              {tick(sort.dir === dir)} <Icon /> {SORT_LABELS[current.type][k]}
            </DropdownMenuItem>
          ))}
        </>}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  )
}
