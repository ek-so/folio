import { createPortal } from 'react-dom'
import BlockMenu from './BlockMenu.jsx'
import TableColumn from './TableColumn.jsx'
import TableCell from './TableCell.jsx'
import WidgetPropertyEditor from './WidgetPropertyEditor.jsx'
import ProgressRing from './ui/progress-ring.jsx'
import { countLabel } from './CountSubmenu.jsx'
import { columnCount } from '../lib/tables.js'
import { OPTION_TYPES } from '../lib/tablePreview.js'

// What's drawn into the tables of a note's preview (MarkdownPreview), each part in its spot: the header cells' menus, the typed
// cells, the rows' ⋯, the count lines, and the dialog with a column's values. `tables`: the note's tables (lib/tablePreview.js
// `tableColumns`); `views`: how they're shown and changed (hooks/useTableViews.js); without `onChange` cells are read-only
export default function NoteTables({ tables, views, onChange }) {
  const { spots, sorts, counted, viewOf, setView, columnOf } = views
  return (
    <>
      {spots.rowMenus.map(spot => {
        const { table: t, row } = spot.dataset
        if (!tables[t]?.edit) return null
        return createPortal(<BlockMenu noun="row" onRemove={() => views.removeRow(t, Number(row))} />, spot, `menu-row-${t}-${row}`)
      })}
      {spots.columns.map(spot => {
        const { table: t, col: c } = spot.dataset
        const col = tables[t]?.columns[c]
        if (!col) return null
        const column = columnOf(t, c)
        return createPortal(
          <TableColumn
            name={col.name} type={col.type} detected={col.detected} picked={col.picked}
            onType={views.setType && (type => views.setType(t, c, type))}
            columns={tables[t].columns} col={Number(c)} sort={sorts[t]} onSort={sort => views.setSort(t, sort)}
            filter={viewOf(t).filters?.[c]} onFilter={f => setView(t, v => ({ ...v, filters: { ...v.filters, [c]: f } }))}
            values={OPTION_TYPES.includes(col.type) ? column.options.map(value => ({ value, count: column.count(value) })) : []}
            onEditValues={column.onReorder && (() => views.setEditingColumn({ key: views.keys[t], c, name: col.name }))}
          />, spot, `column-${t}-${c}`)
      })}
      {spots.cells.map(spot => {
        const { table: t, row: r, col: c } = spot.dataset
        const col = tables[t]?.columns[c]
        const row = tables[t]?.texts[r]
        if (!col || !row) return null // its row was just removed: the spots are read again after this render
        const column = columnOf(t, c)
        return createPortal(
          <TableCell
            type={col.type} name={col.name} text={row[c] ?? ''} column={column}
            onChange={onChange && tables[t].edit ? text => { views.writeCells(t, [{ row: Number(r), col: Number(c), text }]); column.onWrite(text) } : undefined}
          />, spot, `cell-${t}-${r}-${c}`)
      })}
      {spots.counts.map(spot => {
        const { table: t, col: c } = spot.dataset
        const col = tables[t]?.columns[c]
        if (!col || !counted[t][col.name]) return null
        const { done, total } = columnCount(col.type, tables[t].texts.filter((_, r) => views.rowShows(t, r)).map(r => r[c] ?? ''), counted[t][col.name])
        return createPortal(<ProgressRing done={done} total={total} label={`${done} of ${total}: ${countLabel(col.type, counted[t][col.name])}`} />, spot, `count-${t}-${c}`)
      })}
      {views.editingColumn && <ColumnValues tables={tables} views={views} />}
    </>
  )
}

// The dialog with a column's values (its popover's Edit values): added, ordered, renamed, recolored or removed, also ones no row has
function ColumnValues({ tables, views }) {
  const { key, c, name } = views.editingColumn
  const t = views.keys.indexOf(key)
  const column = tables[t]?.columns[c]?.name === name && views.columnOf(t, c) // else the table changed meanwhile (a sync)
  if (!column?.onReorder) return null
  return (
    <WidgetPropertyEditor
      name={name} colors={{ [name]: column.colors }} scopeName="this table" unit="row" onClose={() => views.setEditingColumn(null)}
      act={{
        valuesOf: () => column.options, valueCount: (_, v) => column.count(v), addValue: column.onAdd,
        removeValue: (_, v) => column.onRemoveValue(v), editValue: (_, from, to, color) => column.onEditValue(from, to, color),
        reorderValues: (_, values) => column.onReorder(values),
      }}
    />
  )
}
