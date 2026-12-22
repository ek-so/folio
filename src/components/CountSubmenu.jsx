import { ChartDonut } from '@phosphor-icons/react'
import { RangeFields } from './TableColumn.jsx'
import { Checkbox } from './ui/checkbox.jsx'
import { DropdownMenuItem, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubTrigger, DropdownMenuSubContent } from './ui/dropdown-menu.jsx'
import { dateLabel } from '../lib/dates.js'
import { countRule, withRule } from '../lib/tables.js'

const dayText = d => d ? dateLabel(d) : ''

// What a column of `type` counts, in words ("Done, Late", "Not checked", "10 – 20")
export function countLabel(type, rule) {
  const r = countRule(type, rule)
  if (type === 'checkbox') return r === 'open' ? 'Not checked' : 'Checked'
  if (r === true) return 'Any value'
  if (r.values) return r.values.join(', ')
  const [from, to] = type === 'date' ? [dayText(r.from), dayText(r.to)] : [r.min ?? '', r.max ?? '']
  return from && to ? `${from} – ${to}` : from ? `From ${from}` : `Up to ${to}`
}

// "Show count" submenu of a table's ⋯ in the note preview: its `columns` ([{ name, type, values }]), the ones its count
// line counts (`counted`, { name: rule }, lib/tables.js `countRule`) ticked, each with what it counts. A column opens a submenu to
// choose that; one that only has filled in or not (text, links) is ticked by a tap. The line shows while any is counted,
// a column while anything in it is. `onChange(rules)`; the menus stay open.
export default function CountSubmenu({ columns, counted, onChange }) {
  const set = (name, rule) => onChange(withRule(counted, name, rule))
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger><ChartDonut /> Show count</DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="w-64">
        {columns.map((column, i) => {
          const { name, type } = column
          const label = name || `Column ${i + 1}`
          const rule = counted[name]
          if (type === 'text' || type === 'link') return <Choice key={i} on={Boolean(rule)} onToggle={() => set(name, !rule)}>{label}</Choice>
          return (
            <DropdownMenuSub key={i}>
              <DropdownMenuSubTrigger>
                <Checkbox checked={Boolean(rule)} />
                <span className="min-w-0 flex-1 truncate">{label}</span>
                {rule && <span className="max-w-24 truncate text-sm text-muted-foreground">{countLabel(type, rule)}</span>}
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="w-64">
                <Rules column={column} rule={rule && countRule(type, rule)} onRule={r => set(name, r)} />
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          )
        })}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  )
}

// What a column can count, its `rule` (undefined: not counted) ticked; `onRule(rule)`, null to stop counting it
function Rules({ column: { type, values }, rule, onRule }) {
  if (type === 'checkbox') {
    return [[true, 'Checked'], ['open', 'Not checked']].map(([r, label]) => (
      <Choice key={label} on={rule === r} onToggle={() => onRule(rule === r ? null : r)}>{label}</Choice>
    ))
  }
  const any = <Choice on={rule === true} onToggle={() => onRule(rule === true ? null : true)}>Any value</Choice>
  if (type === 'number' || type === 'date') {
    return <>
      {any}
      <DropdownMenuSeparator />
      {/* Keys typed here would otherwise reach the menu's typeahead */}
      <div className="p-space-sm" onKeyDown={e => e.key !== 'Escape' && e.stopPropagation()}>
        <RangeFields type={type} filter={rule === true ? undefined : rule} onFilter={onRule} />
      </div>
    </>
  }
  const ticked = rule?.values ?? []
  const toggle = v => {
    const next = ticked.includes(v) ? ticked.filter(x => x !== v) : [...ticked, v]
    onRule(next.length ? { values: next } : null)
  }
  const listed = [...new Set([...values, ...ticked])] // one counted that no row has any more can still be unticked
  return <>
    {any}
    {listed.length > 0 && <DropdownMenuSeparator />}
    {listed.map(v => <Choice key={v} on={ticked.includes(v)} onToggle={() => toggle(v)}>{v}</Choice>)}
  </>
}

function Choice({ on, onToggle, children }) {
  return (
    <DropdownMenuItem role="menuitemcheckbox" aria-checked={on} onSelect={e => { e.preventDefault(); onToggle() }}>
      <Checkbox checked={on} /> <span className="truncate">{children}</span>
    </DropdownMenuItem>
  )
}
