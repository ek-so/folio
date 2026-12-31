import { cellText, tableParts } from './noteTables.js'
import { detectType, tableRows } from './tables.js'

// A note's tables in its rendered preview (components/MarkdownPreview.jsx): the spots its React parts are drawn into
// (components/NoteTables.jsx) and where the rows' and columns' grips sit

// Every body row of a table whose rows line up with its markdown (`edit`) gets a `.row-grip` spot to drag it by among the
// table's rows (never above the header), in the note's left gutter beside the table, as other blocks' grips: not in the
// table, which scrolls sideways inside itself and would cut it off. `data-table`, `data-row`; placed level with its row
// by `placeRowGrips`. Its columns, where there are two or more, get a `.column-grip` spot each (`data-col`) above the header,
// in the block for the same reason
export function rowGrips(root, tables) {
  root.querySelectorAll('table').forEach((table, t) => {
    if (!tables[t]?.edit) return
    const block = table.closest('[data-src]')
    for (const tr of table.tBodies[0].rows) block.insertAdjacentHTML('beforeend', `<span class="row-grip" data-table="${t}" data-row="${tr.dataset.row}"></span><span class="row-menu" data-table="${t}" data-row="${tr.dataset.row}"></span>`)
    const { columns } = tables[t]
    if (columns.length > 1) columns.forEach((_, c) => block.insertAdjacentHTML('beforeend', `<span class="column-grip" data-table="${t}" data-col="${c}"></span>`))
  })
}

// The row a `.row-grip` spot drags, or a `.row-menu` spot's ⋯ acts on
export const rowOf = spot => spot.parentElement.querySelector(`tbody > tr[data-row="${spot.dataset.row}"]`)

// The header cell of the column a `.column-grip` spot drags, and all the column's cells
export const headOf = spot => spot.parentElement.querySelector('thead > tr').cells[spot.dataset.col]
export const columnCells = head => [...head.closest('table').querySelectorAll('thead > tr, tbody > tr[data-row]')].map(tr => tr.cells[head.cellIndex]).filter(Boolean)

const MIN_GRIP = 24 // a grip's width (App.css `--grip-w`)

// Each column grip on top of its header cell, as wide as the part of it in sight; none for a column scrolled out of it
export function placeColumnGrips(root) {
  for (const spot of root.querySelectorAll('.column-grip')) {
    const head = headOf(spot)
    const cell = head.getBoundingClientRect()
    const box = head.closest('.table-scroll').getBoundingClientRect()
    const block = spot.parentElement.getBoundingClientRect()
    const left = Math.max(cell.left, box.left)
    const width = Math.min(cell.right, box.right) - left
    spot.hidden = width < MIN_GRIP
    spot.style.left = `${left - block.left}px`
    spot.style.top = `${cell.top - block.top}px`
    spot.style.width = `${width}px`
  }
}

// A table's block grip and ⋯ level with its header row, as tall as it
function placeTableHeads(root) {
  for (const block of root.querySelectorAll('[data-src]')) {
    const head = block.querySelector(':scope > .table-scroll thead tr')
    if (!head) continue
    const row = head.getBoundingClientRect()
    for (const spot of block.querySelectorAll(':scope > .block-grip, :scope > .item-menu[data-block]')) {
      spot.style.top = `${row.top - block.getBoundingClientRect().top}px`
      spot.style.height = `${row.height}px`
    }
  }
}

// Each row grip level with its row, as tall as it; none for a row a filter hides or while the table is shown sorted
export function placeRowGrips(root) {
  placeTableHeads(root)
  placeColumnGrips(root)
  for (const spot of root.querySelectorAll('.row-grip, .row-menu')) {
    const tr = rowOf(spot)
    spot.hidden = !tr || tr.hidden || Boolean(tr.closest('table.table-filtered'))
    if (spot.hidden) continue
    const row = tr.getBoundingClientRect()
    spot.style.top = `${row.top - spot.parentElement.getBoundingClientRect().top}px`
    spot.style.height = `${row.height}px`
  }
}

// A cell that is only a link
const onlyLink = cell => cell.querySelectorAll('.link-spot').length === 1 && !cell.textContent.trim()

export const OPTION_TYPES = ['select', 'multi'] // with values to choose from
const CELL_TYPES = ['select', 'multi', 'date', 'checkbox'] // shown as badges or a checkbox in the cell's place

// Every table gets its index among the note's tables (`data-table`); one with a header and rows a `.table-column` spot in each header cell (TableColumn: `data-table`, the table's
// index among the note's tables, `data-col`); a select's, multi-select's, date's or checkbox's cell gets a `.table-cell`
// spot in place of its text (kept hidden) (TableCell: `data-row`, its body row); a number's is aligned right. A column's type is the
// one picked for its name (`picked`: lib/tables.js), else what its cells look like. Last, a hidden line for its counts (`.table-counts`, a `.table-count` spot per column), shown
// while it counts any. Returns, per table index,
// { columns: [{ name, type, detected, picked, ordered }], texts: each body row's cells' text, edit } (each body row's `data-row` its index; null for a table left
// out); `edit` ({ start, raw }: where the table's markdown is in `content`) only when its rows line up with the markdown's
export function tableColumns(root, content, picked) {
  return [...root.querySelectorAll('table')].map((table, t) => {
    table.dataset.table = t
    const parts = tableParts(table)
    if (!parts) return null
    const { heads, rows } = parts
    const cells = rows.map(tr => [...tr.cells].map(td => ({ text: cellText(td), link: onlyLink(td) })))
    const block = table.closest('[data-src]')
    const start = Number(block?.dataset.src)
    const raw = block ? content.slice(start, start + Number(block.dataset.len)) : ''
    const md = block?.querySelectorAll('table').length === 1 && tableRows(raw)
    const columns = heads.map((th, c) => {
      const name = cellText(th)
      const detected = detectType(cells.map(r => r[c] ?? { text: '', link: false }))
      const chosen = picked[name]?.type
      if (!name) th.classList.add('table-unnamed')
      th.insertAdjacentHTML('beforeend', `<span class="table-column" data-table="${t}" data-col="${c}"></span>`)
      const type = chosen ?? detected
      return { name, type, detected, picked: chosen, ordered: OPTION_TYPES.includes(type) && Boolean(picked[name]?.options) }
    })
    rows.forEach((tr, r) => { tr.dataset.row = r })
    rows.forEach((tr, r) => [...tr.cells].forEach((td, c) => {
      const type = columns[c]?.type
      if (type === 'number') td.classList.add('table-number')
      // Its own content stays, hidden: the note's date badges and images are matched to the text by their order
      if (CELL_TYPES.includes(type)) td.innerHTML = `<span hidden>${td.innerHTML}</span><span class="table-cell" data-table="${t}" data-row="${r}" data-col="${c}"></span>`
    }))
    table.insertAdjacentHTML('beforeend', `<tfoot><tr class="table-counts" hidden>${columns.map(({ type }, c) => `<td${type === 'number' ? ' class="table-number"' : ''}><span class="table-count" data-table="${t}" data-col="${c}"></span></td>`).join('')}</tr></tfoot>`)
    return { columns, texts: cells.map(r => r.map(c => c.text)), edit: md && md.length === rows.length ? { start, raw } : null }
  })
}
