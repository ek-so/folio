import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useTablesContext } from './useTables.js'
import { withCells, sortedRows, cellPasses, columnValues, countsWithValue, cellValues, checkboxText, movedInOrder, reorderTableRows, reorderTableColumns, withoutRow, withNewRow, withNewColumn, undoneOrder, tableKeys, isFiltering } from '../lib/tables.js'
import { OPTION_TYPES, headOf, placeColumnGrips, placeRowGrips } from '../lib/tablePreview.js'

// The types and colors picked for the columns of the note at `path`, a new object only when they change
export function usePickedColumns(path) {
  const pickedNow = useTablesContext().of(path)
  const pickedKey = JSON.stringify(pickedNow)
  return useMemo(() => pickedNow, [pickedKey])
}

// The keys of what's kept for a note's tables while it's open (`headers`: as `tableKeys`'): theirs, and how many tables have that
// header: with one of several alike gone it's dropped, rather than filtering another
const viewKeysOf = headers => {
  const keys = tableKeys(headers)
  return keys.map(key => key && `${key} of ${keys.filter(k => k?.replace(/ #\d+$/, '') === key.replace(/ #\d+$/, '')).length}`)
}

// How the tables of a note's preview are shown and changed: their sorts, filters and counts, their rows' and columns' order, and
// their cells' and columns' values. `ref`: the rendered note; `html`: what's rendered in it (its spots are read again when it
// changes); `tables`: its tables (lib/tablePreview.js `tableColumns`); `picked`: usePickedColumns. components/NoteTables.jsx draws
// what's in the tables, MarkdownPreview their grips
export function useTableViews({ ref, html, tables, picked, path, content, onChange }) {
  const tableSettings = useTablesContext()
  const [rowSpots, setRowSpots] = useState([]) // table rows' spots for ListGrip
  const [columnGripSpots, setColumnGripSpots] = useState([]) // table columns' spots for ListGrip
  const [rowMenuSpots, setRowMenuSpots] = useState([]) // table rows' spots for their ⋯ (BlockMenu)
  const [columnSpots, setColumnSpots] = useState([]) // table header spots for TableColumn
  const [cellSpots, setCellSpots] = useState([]) // table cell spots for TableCell
  const [countSpots, setCountSpots] = useState([]) // tables' count line spots for ProgressRing
  const [tableViews, setTableViews] = useState({}) // { table (its key, `keys`): { filters: { col: filter }, sort } }, while the note is open (`sort` only while sorts can't be saved)
  const [editingColumn, setEditingColumn] = useState(null) // { key, c, name }: the table (its key) and column whose values are in the dialog (here, not in its header: a change redraws the table)
  const scrolled = useRef({}) // { a table's index: how far it's scrolled sideways }
  const added = useRef(null) // the index of the table that just got a new row, to scroll to it

  useLayoutEffect(() => {
    setRowSpots([...ref.current.querySelectorAll('.row-grip')])
    setColumnGripSpots([...ref.current.querySelectorAll('.column-grip')])
    setRowMenuSpots([...ref.current.querySelectorAll('.row-menu')])
    setColumnSpots([...ref.current.querySelectorAll('.table-column')])
    setCellSpots([...ref.current.querySelectorAll('.table-cell')])
    setCountSpots([...ref.current.querySelectorAll('.table-count')])
  }, [html])

  useEffect(() => { setTableViews({}); setEditingColumn(null); scrolled.current = {} }, [path]) // another note: no filters

  // Each table's sort, { col (its index), dir } or null for Manual (the note's order): saved per note and header row
  // (`tableKeys`: a second table with the same header has its own)
  // (`.folio/tables.json`), or, while that can't be saved, kept while the note is open
  const headers = tables.map(data => data ? data.columns.map(c => c.name) : null)
  const keys = tableKeys(headers)
  const viewKeys = viewKeysOf(headers)
  const viewOf = t => tableViews[viewKeys[t]] ?? {}
  const sortsNow = tables.map((data, t) => {
    if (!data) return null
    if (!tableSettings.onSort) return viewOf(t).sort ?? null
    const saved = tableSettings.sortOf(path, keys[t])
    const col = saved ? data.columns.findIndex(c => c.name === saved.col) : -1
    return col < 0 ? null : { col, dir: saved.dir }
  })
  const sortsKey = JSON.stringify(sortsNow)
  const sorts = useMemo(() => sortsNow, [sortsKey, tables])
  const setSort = (t, sort) => tableSettings.onSort
    ? tableSettings.onSort(path, keys[t], sort && { col: tables[t].columns[sort.col].name, dir: sort.dir })
    : setView(t, v => ({ ...v, sort }))
  // A table's rows as shown: indexes in the note's order, sorted by its column
  const orderOf = t => {
    const data = tables[t]
    const sort = sorts[t]
    return sort && data.columns[sort.col] ? sortedRows(data.columns[sort.col].type, data.texts.map(r => r[sort.col] ?? ''), sort.dir, picked[data.columns[sort.col].name]?.options) : data.texts.map((_, r) => r)
  }

  // Whether a table's filters all let a row show
  const rowShows = (t, r) => Object.entries(viewOf(t).filters ?? {}).every(([c, f]) => !tables[t].columns[c] || cellPasses(tables[t].columns[c].type, tables[t].texts[r][c] ?? '', f))

  // The columns each table's count line counts, { name: rule }: saved as its sort is
  const counted = tables.map((data, t) => data ? Object.fromEntries(Object.entries(tableSettings.countsOf(path, keys[t])).filter(([name]) => data.columns.some(c => c.name === name))) : {})
  const setCounts = (t, rules) => rules !== counted[t] && tableSettings.onCounts?.(path, keys[t], rules)
  const countedKey = JSON.stringify(counted.map(rules => Object.keys(rules).length > 0))
  useLayoutEffect(() => {
    ref.current.querySelectorAll('table').forEach((table, t) => {
      const line = table.querySelector('.table-counts')
      if (line) line.hidden = !Object.keys(counted[t] ?? {}).length
    })
  }, [html, countedKey])

  // Rows sorted by a column, those a filter leaves out hidden; a table with none left says so in a row of its own
  useLayoutEffect(() => {
    ref.current.querySelectorAll('table').forEach((table, t) => {
      const data = tables[t]
      const body = table.tBodies[0]
      if (!data || !body) return
      body.querySelector('.table-filter-empty')?.remove()
      const rows = [...body.rows].sort((a, b) => a.dataset.row - b.dataset.row) // in the note's order, whatever a sort did
      const view = viewOf(t)
      table.classList.toggle('table-filtered', Object.values(view.filters ?? {}).some(isFiltering)) // its rows can't be dragged (placeRowGrips)
      // Never while typing in one of its cells (every save comes by here): a row put back in the page loses the focus, which on a
      // touch screen ends editing. The end of editing redraws the table, in order
      if (!body.querySelector('.editing-cell :focus')) orderOf(t).forEach(r => body.append(rows[r]))
      rows.forEach((tr, r) => {
        tr.hidden = !rowShows(t, r)
      })
      if (rows.every(tr => tr.hidden)) {
        body.insertAdjacentHTML('beforeend', `<tr class="table-filter-empty"><td colspan="${data.columns.length}">No rows match the filters.</td></tr>`)
      }
    })
    placeRowGrips(ref.current)
  }, [html, tables, tableViews, sorts])
  // A redraw (a cell's editor opened or closed, a change) keeps each wide table scrolled sideways to where it was: put back once
  // what's drawn in its cells is there, as wide as before
  useLayoutEffect(() => {
    const boxOf = table => table.closest('.table-scroll')
    ref.current.querySelectorAll('table').forEach((table, t) => { if (scrolled.current[t] && boxOf(table)) boxOf(table).scrollLeft = scrolled.current[t] })
    const el = ref.current
    const keep = e => el.querySelectorAll('table').forEach((table, t) => { if (boxOf(table) === e.target) scrolled.current[t] = e.target.scrollLeft })
    el.addEventListener('scroll', keep, true)
    return () => el.removeEventListener('scroll', keep, true)
  }, [html, columnSpots, cellSpots])
  // A new row below the screen is scrolled to (a note's own scroll only: a Note widget's card has none), once what's drawn in the cells is there
  useLayoutEffect(() => {
    const row = added.current !== null && [...ref.current.querySelectorAll('table')[added.current]?.tBodies[0]?.rows ?? []].at(-1)
    added.current = null
    if (!row) return
    const box = ref.current.parentElement
    box.scrollTop += Math.max(0, row.getBoundingClientRect().bottom - box.getBoundingClientRect().bottom)
  }, [cellSpots])
  // Columns widen with what's drawn in them and move as their table scrolls sideways: their grips follow
  useLayoutEffect(() => {
    const el = ref.current
    const place = () => placeColumnGrips(el)
    const resizes = new ResizeObserver(place)
    columnGripSpots.forEach(spot => resizes.observe(headOf(spot)))
    el.addEventListener('scroll', place, true)
    return () => { resizes.disconnect(); el.removeEventListener('scroll', place, true) }
  }, [columnGripSpots])
  // With a mouse a row's grip and ⋯, and a column's grip, show while a cell of theirs (or they) are hovered (`data-hover`, App.css)
  const hovered = useRef([])
  function hoverCell(e) {
    const spot = e.target.closest?.('.row-grip, .row-menu, .column-grip')
    const cell = e.target.closest?.('thead > tr > th, tbody > tr[data-row] > td')
    const row = spot ? spot.dataset.row : cell?.parentElement.dataset.row
    const col = spot ? spot.dataset.col : cell && String(cell.cellIndex)
    const spots = [...(spot ?? cell)?.closest('[data-src]')?.querySelectorAll('.row-grip, .row-menu, .column-grip') ?? []]
      .filter(g => g.dataset.row !== undefined ? g.dataset.row === row : g.dataset.col === col)
    hovered.current.filter(g => !spots.includes(g)).forEach(g => g.removeAttribute('data-hover'))
    spots.forEach(g => g.setAttribute('data-hover', ''))
    hovered.current = spots
  }
  function leaveCells() {
    hovered.current.forEach(g => g.removeAttribute('data-hover'))
    hovered.current = []
  }

  // `content` with a table's cells written (`edits`: [{ row, col, text }])
  const writeCells = (t, edits) => {
    const { start, raw } = tables[t].edit
    onChange(content.slice(0, start) + withCells(raw, edits) + content.slice(start + raw.length))
  }
  const setView = (t, edit) => setTableViews(v => ({ ...v, [viewKeys[t]]: edit(v[viewKeys[t]] ?? {}) }))
  // A column's type picked: its filter, of its old type, goes
  const setType = tableSettings.onType && ((t, c, type) => {
    tableSettings.onType(path, tables[t].columns[c].name, type)
    setView(t, v => ({ ...v, filters: { ...v.filters, [c]: null } }))
  })

  // A table's row (`active`) dropped next to another (`over`): the rows are written in the order shown with it in its
  // new place. In a sorted table that order becomes the note's, and the sort Manual, with Undo: it puts back the
  // sort and the rows' order, keeping any edit made since (as long as the table still has as many rows)
  const latest = useRef()
  latest.current = { content, tables, onChange }
  function dropRow(active, over, after) {
    const [, t, from] = String(active.id).split(':').map(Number)
    const to = Number(String(over.id).split(':')[2])
    if (!tables[t]?.edit) return // the table changed meanwhile (a sync): its rows no longer line up with the note
    const order = movedInOrder(orderOf(t), from, to, after)
    if (order.every((r, i) => r === i)) return
    const { start, raw } = tables[t].edit
    onChange(content.slice(0, start) + reorderTableRows(raw, order) + content.slice(start + raw.length))
    const sort = sorts[t]
    if (!sort) return
    setSort(t, null)
    toast.success('Sorting changed to Manual', { action: { label: 'Undo', onClick: () => {
      setSort(t, sort)
      const now = latest.current
      const edit = now.tables[t]?.edit
      if (!edit || now.tables[t].texts.length !== order.length) return
      now.onChange(now.content.slice(0, edit.start) + reorderTableRows(edit.raw, undoneOrder(order)) + now.content.slice(edit.start + edit.raw.length))
    } } })
  }

  // A table's column (`active`) dropped next to another (`over`): every line of the table is written with its cells in the
  // new order. Its filters, kept by the column's place, move along (as its sort does while it can't be saved)
  function dropColumn(active, over, after) {
    const [, t, from] = String(active.id).split(':').map(Number)
    const to = Number(String(over.id).split(':')[2])
    if (!tables[t]?.edit) return // the table changed meanwhile, as in dropRow
    const order = movedInOrder(tables[t].columns.map((_, c) => c), from, to, after)
    const { start, raw } = tables[t].edit
    const moved = reorderTableColumns(raw, order)
    if (moved === raw) return
    onChange(content.slice(0, start) + moved + content.slice(start + raw.length))
    const place = undoneOrder(order)
    setView(t, v => ({
      ...v,
      filters: Object.fromEntries(Object.entries(v.filters ?? {}).map(([c, f]) => [place[c], f])),
      sort: v.sort && { ...v.sort, col: place[v.sort.col] },
    }))
  }

  // What a typed column's cells need (TableCell): its values, colors and counts, and, with `onChange`, its values'
  // removal and renaming in every row (and their colors and order, saved for the note's column). Once the order is saved
  // (`saved`) it lists every value the column offers, so what's added, renamed or removed changes it too
  function columnOf(t, c) {
    const { columns, texts, edit } = tables[t]
    const { name, type } = columns[c]
    const cells = texts.map(r => r[c] ?? '')
    const has = (text, v) => type === 'multi' ? cellValues(text).includes(v) : text.trim() === v
    const rewrite = (from, to) => count(from) && writeCells(t, cells.flatMap((text, row) => !has(text, from) ? [] : [{
      row, col: c, text: type === 'multi' ? [...new Set(cellValues(text).map(x => x === from ? to : x).filter(Boolean))].join(', ') : to,
    }]))
    const editable = onChange && edit
    const count = v => cells.filter(text => has(text, v)).length
    const saved = picked[name]?.options
    const options = columnValues(type, cells, saved)
    const save = editable && tableSettings.onOptions && OPTION_TYPES.includes(type) ? values => tableSettings.onOptions(path, name, type, [...new Set(values)]) : undefined
    return {
      options,
      colors: picked[name]?.colors ?? {},
      count,
      checkboxText: checked => checkboxText(cells, checked),
      onWrite: text => { // a cell's new text: a value typed there joins the saved ones
        const added = saved && OPTION_TYPES.includes(type) ? columnValues(type, [text]).filter(v => !saved.includes(v)) : []
        if (added.length) save?.([...saved, ...added])
      },
      onAdd: save && (v => {
        if (type === 'multi' && v.includes(',')) return 'A comma separates values here, so a value can\'t have one.'
        if (!options.includes(v)) save([...options, v])
        return null
      }),
      onReorder: save,
      onRemoveValue: editable && (v => {
        rewrite(v, '')
        setCounts(t, countsWithValue(counted[t], name, v, null))
        if (saved?.includes(v)) save?.(saved.filter(x => x !== v))
      }),
      onEditValue: editable && tableSettings.onColor && ((from, to, color) => {
        if (to !== from) {
          rewrite(from, to)
          setCounts(t, countsWithValue(counted[t], name, from, to))
          if (saved?.includes(from)) save?.(saved.map(v => v === from ? to : v))
        }
        tableSettings.onColor(path, name, to, color) // the old value keeps its color: another table with this column may still have it
      }),
    }
  }

  // Without a row, in the note as it is by then
  function removeRow(t, row) {
    const now = latest.current
    const edit = now.tables[t]?.edit
    if (edit) now.onChange(now.content.slice(0, edit.start) + withoutRow(edit.raw, row) + now.content.slice(edit.start + edit.raw.length))
  }

  // An empty row at the bottom, or an empty column on the right, of table `t` (its index), whose block is `start` to `end` in the
  // note; one with only a header has no `tables[t]`. Filters that would hide the new row go
  const writeTable = ({ start, end }, edit) => {
    const next = content.slice(0, start) + edit(content.slice(start, end)) + content.slice(end)
    onChange(next)
    return next
  }
  function addRow(t, block) {
    added.current = t
    writeTable(block, withNewRow)
    if (tables[t]) setView(t, v => ({ ...v, filters: Object.fromEntries(Object.entries(v.filters ?? {}).filter(([c, f]) => cellPasses(tables[t].columns[c]?.type, '', f))) }))
  }
  // The new column changes the table's header, which its sort, counts and filters are kept by: they follow
  function addColumn(t, block) {
    scrolled.current[t] = 1e6 // to its right end, where the new column is
    const next = writeTable(block, withNewColumn)
    tableSettings.onEdited?.(path, content, next)
    const to = viewKeysOf(headers.map((names, i) => names && i === t ? [...names, ''] : names))
    setTableViews(v => Object.fromEntries(viewKeys.flatMap((key, i) => v[key] ? [[to[i], v[key]]] : [])))
  }

  return {
    keys, sorts, counted, viewOf, rowShows, setView, setSort, setCounts: tableSettings.onCounts && setCounts, setType,
    columnOf, writeCells, dropRow, dropColumn, removeRow, addRow, addColumn, editingColumn, setEditingColumn,
    spots: { rowGrips: rowSpots, columnGrips: columnGripSpots, rowMenus: rowMenuSpots, columns: columnSpots, cells: cellSpots, counts: countSpots },
    hover: { onPointerOver: hoverCell, onPointerLeave: leaveCells },
  }
}
