import { useMemo, useEffect, useLayoutEffect, useRef, useState, forwardRef, useImperativeHandle } from 'react'
import { safeHtml } from '../lib/sanitize.js'
import { withoutTitleHeading, titleHeadingSpan } from '../lib/frontmatter.js'
import { renderBlocks, keptSpaces, tapOffset, taskOffsets, resolveImage, linkSpans, splitImageAlt, imageSpans, withImageWidth, listsIn, moveListItem, moveBlock, firstWord, removeListItem, removeBlock, withTick, itemTag, withItemTag, noteTags } from '../lib/markdown.js'
import { useRepoImages } from '../hooks/useRepoImages.js'
import { linkSpots, openLink } from '../lib/previewLinks.js'
import { cn, isPortaled } from '../lib/utils.js'
import { CaretRight } from '@phosphor-icons/react'
import { createPortal } from 'react-dom'
import LinkBadge from './LinkBadge.jsx'
import { DateField } from './DateBadge.jsx'
import { useDateEdits } from '../hooks/useDateEdits.js'
import { useLinkEdits } from '../hooks/useLinkEdits.jsx'
import ListGrip from './ListGrip.jsx'
import TagSubmenu from './TagSubmenu.jsx'
import BlockMenu from './BlockMenu.jsx'
import { Badge } from './ui/badge.jsx'
import ImageHandle from './ImageHandle.jsx'
import TableColumn from './TableColumn.jsx'
import TableCell from './TableCell.jsx'
import CountSubmenu, { countLabel } from './CountSubmenu.jsx'
import ProgressRing from './ui/progress-ring.jsx'
import WidgetPropertyEditor from './WidgetPropertyEditor.jsx'
import { detectType, tableRows, withCells, sortedRows, cellPasses, columnValues, columnCount, countsWithValue, cellValues, checkboxText, movedInOrder, reorderTableRows, reorderTableColumns, withoutRow, undoneOrder, tableKeys, isFiltering } from '../lib/tables.js'
import { cellText, tableParts } from '../lib/noteTables.js'
import { toast } from 'sonner'
import { useTablesContext } from '../hooks/useTables.js'
import { DndContext, DragOverlay, closestCenter } from '@dnd-kit/core'
import { useDragSensors } from '../hooks/useDragSensors.js'

// Text node and offset under a screen point
function caretAt(x, y) {
  if (document.caretRangeFromPoint) {
    const r = document.caretRangeFromPoint(x, y)
    return r && { node: r.startContainer, offset: r.startOffset }
  }
  const p = document.caretPositionFromPoint?.(x, y)
  return p && { node: p.offsetNode, offset: p.offset }
}

// Two taps within this time and distance count as a double tap
export const DOUBLE_TAP_MS = 350
// What in the preview handles its own taps (a link, an accordion's summary, a grip, a table's menus): never a double tap
export const OWN_CLICKS = 'a, img, summary, .link-spot, .list-grip, .block-grip, .item-menu, .row-grip, .row-menu, .column-grip, .image-handle, .table-column, .table-cell, .table-filter-empty, .table-counts'
const DOUBLE_TAP_PX = 30

const LONG_WORD = /(\S{16,})/
const BREAK_EVERY = 8

// Long unbroken words (tokens, URLs) in table cells get <wbr> break points,
// so tables fit the screen without splitting short words. <wbr> adds no
// characters, so copied text stays intact.
function breakLongWords(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const nodes = []
  while (walker.nextNode()) {
    const node = walker.currentNode
    if (node.parentElement.closest('td, th') && LONG_WORD.test(node.data)) nodes.push(node)
  }
  for (const node of nodes) {
    // split() with a capture group puts the long words at odd indexes
    const parts = node.data.split(LONG_WORD).flatMap((part, i) => {
      if (i % 2 === 0) return part ? [part] : []
      const chunks = part.match(new RegExp(`.{1,${BREAK_EVERY}}`, 'g'))
      return chunks.flatMap((chunk, j) => j ? [document.createElement('wbr'), chunk] : [chunk])
    })
    node.replaceWith(...parts)
  }
}

// Spaces kept as written in the note's text (`keptSpaces`), not in code, where they already are
function keepSpaces(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const nodes = []
  while (walker.nextNode()) {
    const node = walker.currentNode
    if (node.data.includes(' ') && !node.parentElement.closest('pre, code')) nodes.push(node)
  }
  for (const node of nodes) {
    const kept = keptSpaces(node.data, node.previousSibling?.nodeName === 'BR')
    if (kept !== node.data) node.data = kept
  }
}

// A rendered list item's first word: its link and date badges' spots count as their typed text, its sub-lists don't
function itemWord(li) {
  const copy = li.cloneNode(true)
  copy.querySelectorAll('ul, ol').forEach(l => l.remove())
  copy.querySelectorAll('.link-spot').forEach(s => s.replaceWith(s.dataset.text))
  copy.querySelectorAll('.date-spot').forEach(s => s.replaceWith(s.dataset.raw))
  copy.querySelectorAll('.tag-spot').forEach(s => s.remove())
  return firstWord(copy.textContent)
}

// List items get a `.list-grip` spot to drag them by (ListGrip) and an `.item-menu` spot for their ⋯ (BlockMenu): `data-list` (its list's index in
// the returned lists, offsets into the note) and `data-item`. Only where the block's lists line up
// with its markdown (listsIn: as many lists and items, each starting with the same word): not in a
// quote, for one
function listGrips(root, content) {
  const lists = []
  for (const block of root.querySelectorAll('[data-src]')) {
    const start = Number(block.dataset.src)
    const found = listsIn(content.slice(start, start + Number(block.dataset.len)))
    const rendered = [...block.querySelectorAll('ul, ol')].map(l => l.querySelectorAll(':scope > li'))
    if (!found.length || found.length !== rendered.length || found.some((l, i) => l.items.length !== rendered[i].length || l.items.some((it, j) => it.word !== itemWord(rendered[i][j])))) continue
    found.forEach((list, i) => {
      const key = lists.push({ ...list, items: list.items.map(it => ({ start: start + it.start, end: start + it.end })) }) - 1
      rendered[i].forEach((li, j) => li.insertAdjacentHTML('afterbegin', `<span class="item-menu" data-list="${key}" data-item="${j}"></span><span class="list-grip" data-list="${key}" data-item="${j}"></span>`))
    })
  }
  return lists
}

// Every top-level block (paragraph, heading, list, quote, code, accordion…) gets a `.block-grip` spot to drag it by
// (ListGrip, in the note's left gutter: App.css) and an `.item-menu` spot for its ⋯ (BlockMenu, in the right one), `data-item` its index; returns the blocks' markdown spans
function blockGrips(root) {
  return [...root.children].filter(el => el.matches('[data-src]')).map((block, i) => {
    block.insertAdjacentHTML('afterbegin', `<span class="item-menu" data-block="${i}"></span><span class="block-grip" data-item="${i}"></span>`)
    const start = Number(block.dataset.src)
    return { start, end: start + Number(block.dataset.len) }
  })
}

// What a block is called in its ⋯'s dialog
const BLOCK_NOUNS = { P: 'paragraph', TABLE: 'table', BLOCKQUOTE: 'quote', PRE: 'code block', UL: 'list', OL: 'list', DETAILS: 'accordion', HR: 'divider', H1: 'heading', H2: 'heading', H3: 'heading', H4: 'heading', H5: 'heading', H6: 'heading' }
const blockNoun = block => {
  const el = [...block.children].find(el => !el.matches('.block-grip, .item-menu'))
  return BLOCK_NOUNS[el?.matches('.table-scroll') ? 'TABLE' : el?.tagName] ?? 'block' // a table sits in its scroll box
}

const BLOCKS = 'blocks' // the blocks' ids ("blocks:3"), beside the lists' ("2:1": list, item) and table rows' ("row:0:2": table, row) and columns' ("column:0:1": table, column)
const ROW = 'row'
const COLUMN = 'column'

// Every body row of a table whose rows line up with its markdown (`edit`) gets a `.row-grip` spot to drag it by among the
// table's rows (never above the header), in the note's left gutter beside the table, as other blocks' grips: not in the
// table, which scrolls sideways inside itself and would cut it off. `data-table`, `data-row`; placed level with its row
// by `placeRowGrips`. Its columns, where there are two or more, get a `.column-grip` spot each (`data-col`) above the header,
// in the block for the same reason
function rowGrips(root, tables) {
  root.querySelectorAll('table').forEach((table, t) => {
    if (!tables[t]?.edit) return
    const block = table.closest('[data-src]')
    for (const tr of table.tBodies[0].rows) block.insertAdjacentHTML('beforeend', `<span class="row-grip" data-table="${t}" data-row="${tr.dataset.row}"></span><span class="row-menu" data-table="${t}" data-row="${tr.dataset.row}"></span>`)
    const { columns } = tables[t]
    if (columns.length > 1) columns.forEach((_, c) => block.insertAdjacentHTML('beforeend', `<span class="column-grip" data-table="${t}" data-col="${c}"></span>`))
  })
}

// The row a `.row-grip` spot drags, or a `.row-menu` spot's ⋯ acts on
const rowOf = spot => spot.parentElement.querySelector(`tbody > tr[data-row="${spot.dataset.row}"]`)

// The header cell of the column a `.column-grip` spot drags, and all the column's cells
const headOf = spot => spot.parentElement.querySelector('thead > tr').cells[spot.dataset.col]
const columnCells = head => [...head.closest('table').querySelectorAll('thead > tr, tbody > tr[data-row]')].map(tr => tr.cells[head.cellIndex]).filter(Boolean)

// Each column grip on top of its header cell, as wide as the part of it in sight; none for a column scrolled out of it
function placeColumnGrips(root) {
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
const MIN_GRIP = 24 // a grip's width (App.css `--grip-w`)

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
function placeRowGrips(root) {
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

// Each item's ⋯ right after the end of its text (a list item's own line, not its sub-items'; a paragraph's or heading's last
// line), a short gap off it, so it isn't far from a short line; where there's no room left on the line it goes to the
// gutter on the note's right, still level with that line (a link badge's ⋯ there: a badge is taller than a line of text);
// any other block (a table, a quote, code) keeps it in the gutter at its top (App.css)
const MENU_GAP = 4
function placeMenus(root) {
  for (const spot of root.querySelectorAll('.item-menu')) {
    spot.style.left = spot.style.top = ''
    const owner = spot.parentElement
    const range = document.createRange()
    let nested = null // a list item's sub-list, not part of its own line
    if (owner.tagName === 'LI') {
      const own = [...owner.childNodes].filter(n => !(n.nodeType === Node.ELEMENT_NODE && n.matches('ul, ol, .item-menu, .list-grip')))
      nested = owner.querySelector(':scope > ul, :scope > ol')
      const content = own.filter(n => !nested || !(nested.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING))
      if (!content.length) continue
      range.setStartBefore(content[0])
      range.setEndAfter(content.at(-1))
    } else {
      const text = [...owner.children].find(el => !el.matches('.block-grip, .item-menu'))
      if (!text?.matches('p, h1, h2, h3, h4, h5, h6')) continue
      range.selectNodeContents(text)
    }
    // the text's last line: what sits level with its lowest box (a link badge wrapped onto a line of its own counts whole)
    // (the range lists a selected element's own box only, not its children's: an inline link badge lives in them)
    const inside = [...range.commonAncestorContainer.querySelectorAll('*')].filter(el => range.intersectsNode(el) && !el.closest('.item-menu, .list-grip') && !nested?.contains(el))
    // a link badge cuts its text short (`truncate`) but the text's own box still runs past it: cut to the badge
    const badges = inside.filter(el => el.matches('.link-badge')).map(el => el.getBoundingClientRect())
    const clip = r => { const b = badges.find(b => r.left >= b.left - 1 && r.left < b.right && r.top >= b.top - 1 && r.bottom <= b.bottom + 1); return b && r.right > b.right ? { top: r.top, bottom: r.bottom, height: r.height, width: r.width, right: b.right } : r }
    const rects = [...range.getClientRects(), ...inside.flatMap(el => [...el.getClientRects()])].filter(r => r.width).map(clip)
    const lowest = rects.reduce((a, r) => !a || r.bottom > a.bottom ? r : a, null)
    const line = lowest && rects.filter(r => (r.top + r.bottom) / 2 > lowest.top && (r.top + r.bottom) / 2 < lowest.bottom)
    const last = lowest && { right: Math.max(...line.map(r => r.right)), top: lowest.top, height: lowest.height }
    const box = spot.offsetParent?.getBoundingClientRect()
    if (!last || !box) continue
    const left = last.right - box.left + MENU_GAP
    if (left + spot.offsetWidth <= box.width) spot.style.left = `${left}px`
    spot.style.top = `${last.top + last.height / 2 - box.top - spot.offsetHeight / 2}px`
  }
}

// What a drag moves: a block, a table's row (rows of that table only) or a list item
const kindOf = id => {
  const [kind, t] = String(id).split(':')
  return kind === BLOCKS ? BLOCKS : kind === ROW || kind === COLUMN ? `${kind}:${t}` : 'list'
}

// A dragged list item lands next to any item of the note but its own sub-items, a block next to another block, a table's
// row or column next to another of its table
const otherOfKind = args => {
  const { active } = args
  const kind = kindOf(active.id)
  return closestCenter({ ...args, droppableContainers: args.droppableContainers.filter(c => kindOf(c.id) === kind && (kind !== 'list' || !active.data.current.item.contains(c.node.current) || c.node.current === active.data.current.item)) })
}

const isColumn = active => String(active?.id).startsWith(`${COLUMN}:`)

// Below the middle of the item or block it is over (a column: right of it), a dragged one lands after it, else before
const dropAfter = ({ active, over }) => {
  const moved = active.rect.current.translated
  if (isColumn(active)) return Boolean(moved && over) && moved.left + moved.width / 2 > over.rect.left + over.rect.width / 2
  return Boolean(moved && over) && moved.top + moved.height / 2 > over.rect.top + over.rect.height / 2
}

// A dragged item's copy only goes up and down, a column's only sideways
const alongAxis = ({ active, transform }) => isColumn(active) ? { ...transform, y: 0 } : { ...transform, x: 0 }

// The copy of a dragged item or block that follows the pointer (DragOverlay): its HTML as the preview shows it, a list
// item inside a list of its kind so it keeps its marker, a column (its header cell) as a table of its cells in sight, each
// as tall as its row
function ghostHtml(item) {
  if (item.tagName === 'TH') {
    const rows = columnCells(item).filter(cell => !cell.parentElement.hidden).map(cell => {
      const copy = cell.cloneNode(true)
      copy.classList.remove('list-drop-before', 'list-drop-after', 'list-dragging')
      return `<tr style="height: ${cell.parentElement.getBoundingClientRect().height}px">${copy.outerHTML}</tr>`
    })
    return `<table><tbody>${rows.join('')}</tbody></table>`
  }
  const copy = item.cloneNode(true)
  copy.classList.remove('list-drop-before', 'list-drop-after')
  copy.querySelectorAll('.block-grip, .list-grip, .item-menu, .row-grip, .row-menu, .column-grip').forEach(g => g.remove()) // its handles stay behind
  if (item.tagName === 'TR') return `<table><tbody>${copy.outerHTML}</tbody></table>`
  if (item.tagName !== 'LI') return copy.outerHTML
  const list = item.parentElement
  const start = list.tagName === 'OL' ? ` start="${(Number(list.getAttribute('start')) || 1) + [...list.children].indexOf(item)}"` : ''
  return `<${list.tagName.toLowerCase()}${start} class="${list.className}">${copy.outerHTML}</${list.tagName.toLowerCase()}>`
}

// `content` with what was dragged (`active`, a block or a list item; a table's row or column is MarkdownPreview's `dropRow`, `dropColumn`) moved
// next to what it was dropped on (`over`)
function dropped(content, lists, blocks, active, over, after) {
  const [kind, from] = String(active.id).split(':')
  const [, to] = String(over.id).split(':')
  if (kind === BLOCKS) {
    return moveBlock(content, blocks, Number(from), Number(to) + (after ? 1 : 0))
  }
  return moveListItem(content, lists, [Number(kind), Number(from)], String(over.id).split(':').map(Number), after)
}

// A cell that is only a link
const onlyLink = cell => cell.querySelectorAll('.link-spot').length === 1 && !cell.textContent.trim()

const OPTION_TYPES = ['select', 'multi'] // with values to choose from
const CELL_TYPES = ['select', 'multi', 'date', 'checkbox'] // shown as badges or a checkbox in the cell's place

// Every table with a header gets a `.table-column` spot in each header cell (TableColumn: `data-table`, the table's
// index among the note's tables, `data-col`); a select's, multi-select's, date's or checkbox's cell gets a `.table-cell`
// spot in place of its text (kept hidden) (TableCell: `data-row`, its body row); a number's is aligned right. A column's type is the
// one picked for its name (`picked`: lib/tables.js), else what its cells look like. Last, a hidden line for its counts (`.table-counts`, a `.table-count` spot per column), shown
// while it counts any. Returns, per table index,
// { columns: [{ name, type, detected, picked, ordered }], texts: each body row's cells' text, edit } (each body row's `data-row` its index; null for a table left
// out); `edit` ({ start, raw }: where the table's markdown is in `content`) only when its rows line up with the markdown's
function tableColumns(root, content, picked) {
  return [...root.querySelectorAll('table')].map((table, t) => {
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

// <img> elements in `root` that show repo files: [img, repo path]
const repoImages = (root, notePath) => [...root.querySelectorAll('img')]
  .map(img => [img, resolveImage(notePath, img.getAttribute('src'))])
  .filter(([, repoPath]) => repoPath !== null)

// Rendered note, read-only apart from task checkboxes, links' Edit link / Remove and dragging
// list items, and the note's blocks, into another order (with `onChange`). Double-tapping (or
// double-clicking) text calls onDoubleTap with the markdown offset of the (and, second, where on the screen: { x, y })
// tapped word (empty space: the end of the note). `marks` ({ offset: 'added' | 'removed' }, lib/versions.js
// `diffNote`): the blocks starting there are colored as added or removed (a version's changes). `hideTitle`: the
// "# heading" the note's title comes from isn't shown (`withoutTitleHeading`: its title shows above it already).
// On mount, scrolls the block holding `scrollTo` (a markdown
// offset) into view. The ref's
// visibleOffset() is the markdown offset of the first block on screen, where
// editing starts. `children` render above the note (a double tap there edits
// from the start of the file) and `footer` below it; both scroll with it.
const MarkdownPreview = forwardRef(function MarkdownPreview({ content, path, files, marks, hideTitle, scrollTo, accordionState, editAccordionAt, accordionEditor, onDoubleTap, onChange, onOpenFile, onNavigate, footer, children }, handle) {
  const ref = useRef()
  const scrollRef = useRef()
  const lastTap = useRef(null) // { time, x, y } of the previous tap on text
  const ownAccordionState = useRef(new Set())
  const openDetails = accordionState ?? ownAccordionState // indexes of accordions opened by the reader
  const [carets, setCarets] = useState([]) // accordion title spots for CaretRight
  const [links, setLinks] = useState([]) // link spots for LinkBadge
  const [dates, setDates] = useState([]) // date spots for DateBadge
  const [grips, setGrips] = useState([]) // list item spots for ListGrip
  const [drop, setDrop] = useState(null) // { id, side } of the item a list item is being dragged over
  const [ghost, setGhost] = useState(null) // the dragged item's HTML, for its copy under the pointer
  const [blockSpots, setBlockSpots] = useState([]) // block spots for ListGrip
  const [rowSpots, setRowSpots] = useState([]) // table rows' spots for ListGrip
  const [columnGripSpots, setColumnGripSpots] = useState([]) // table columns' spots for ListGrip
  const [rowMenuSpots, setRowMenuSpots] = useState([]) // table rows' spots for their ⋯ (BlockMenu)
  const [menuSpots, setMenuSpots] = useState([]) // list items' and blocks' spots for BlockMenu
  const [tagSpots, setTagSpots] = useState([]) // each ==tag=='s spot
  const [handles, setHandles] = useState([]) // image spots for ImageHandle
  const [columnSpots, setColumnSpots] = useState([]) // table header spots for TableColumn
  const [cellSpots, setCellSpots] = useState([]) // table cell spots for TableCell
  const [countSpots, setCountSpots] = useState([]) // tables' count line spots for ProgressRing
  const [tableViews, setTableViews] = useState({}) // { table (its key, `keys`): { filters: { col: filter }, sort } }, while the note is open (`sort` only while sorts can't be saved)
  const [editingColumn, setEditingColumn] = useState(null) // { key, c, name }: the table (its key) and column whose values are in the dialog (here, not in its header: a change redraws the table)
  const tableSettings = useTablesContext()
  const pickedNow = tableSettings.of(path)
  const pickedKey = JSON.stringify(pickedNow)
  const picked = useMemo(() => pickedNow, [pickedKey]) // the note's columns' picked types and colors, a new object only when they change
  const sensors = useDragSensors()

  useImperativeHandle(handle, () => ({
    visibleOffset() {
      const top = scrollRef.current.getBoundingClientRect().top
      const block = [...ref.current.querySelectorAll('[data-src]')].find(el => el.getBoundingClientRect().bottom > top)
      return block ? Number(block.dataset.src) : 0
    },
  }))
  const [brokenTip, setBrokenTip] = useState(null)
  const tipTimer = useRef()
  const linkHandlerRef = useRef()

  const spans = useMemo(() => linkSpans(content), [content])
  const linkEdits = useLinkEdits(content, onChange)
  const dateProps = useDateEdits(content, onChange)
  const [html, imagePaths, lists, blocks, tables] = useMemo(() => {
    const sanitized = safeHtml(hideTitle ? renderBlocks(withoutTitleHeading(content), titleHeadingSpan(content)) : renderBlocks(content))
    const tpl = document.createElement('template')
    tpl.innerHTML = sanitized
    linkSpots(tpl.content, path, files, spans)
    if (marks) for (const block of tpl.content.children) {
      const kind = marks[block.dataset.src]
      if (kind) block.dataset.diff = kind
    }
    breakLongWords(tpl.content)
    // Task list items: remove bullet, enable checkbox, record markdown offset
    for (const cb of tpl.content.querySelectorAll('input[type="checkbox"]')) {
      cb.closest('li')?.classList.add('task-item')
      if (onChange) cb.removeAttribute('disabled') // without onChange (a picture of a note) they can't be ticked
      const block = cb.closest('[data-src]')
      if (!block) continue
      const blockStart = Number(block.dataset.src)
      const blockRaw = content.slice(blockStart, blockStart + Number(block.dataset.len))
      const idx = [...block.querySelectorAll('input[type="checkbox"]')].indexOf(cb)
      const at = taskOffsets(blockRaw)[idx]
      if (at !== undefined) cb.dataset.offset = String(blockStart + at)
    }
    // Accordion titles start with a spot for Phosphor's caret, rendered into
    // it below (▸, turned ▾ when open in App.css), the title itself in one
    // piece beside it (bold, links and a heading flow as text)
    for (const summary of tpl.content.querySelectorAll('summary')) {
      const title = document.createElement('div')
      title.className = 'summary-title'
      title.append(...summary.childNodes)
      summary.append(title)
      summary.insertAdjacentHTML('afterbegin', '<span class="summary-caret" aria-hidden="true"></span>')
    }
    const tables = tableColumns(tpl.content, content, picked)
    if (onChange) rowGrips(tpl.content, tables)
    keepSpaces(tpl.content) // after the tables have read their cells' text: what's written back keeps plain spaces
    const lists = onChange ? listGrips(tpl.content, content) : []
    const blocks = onChange ? blockGrips(tpl.content) : []
    // Images: the width in their alt text ("photo|300") is applied and taken out of the alt; with `onChange`, each in
    // a frame with a spot for its resize handle, where the page's images line up with the markdown's (not in a link)
    const imgs = [...tpl.content.querySelectorAll('img')]
    const aligned = onChange && imgs.length === imageSpans(content).length
    imgs.forEach((img, i) => {
      const { alt, width } = splitImageAlt(img.getAttribute('alt') ?? '')
      img.setAttribute('alt', alt)
      if (width) img.style.width = `${width}px`
      if (!aligned || img.closest('a')) return
      const frame = document.createElement('span')
      frame.className = 'image-frame'
      img.replaceWith(frame)
      frame.append(img)
      frame.insertAdjacentHTML('beforeend', `<span class="image-handle" data-image="${i}"></span>`)
    })
    return [tpl.innerHTML, repoImages(tpl.content, path).map(([, repoPath]) => repoPath), lists, blocks, tables]
  }, [content, path, files, spans, Boolean(onChange), picked, marks, hideTitle])

  const images = useRepoImages(imagePaths, files)

  // Repo images swapped for loaded data URLs
  const loadedHtml = useMemo(() => {
    const tpl = document.createElement('template')
    tpl.innerHTML = html
    for (const [img, repoPath] of repoImages(tpl.content, path)) {
      if (images[repoPath]) img.setAttribute('src', images[repoPath])
      else img.removeAttribute('src')
    }
    return tpl.innerHTML
  }, [html, images, path])

  // Keep the portal mounted while typing, even if a preview image finishes loading.
  const editingHtml = useRef(null)
  const withImages = editAccordionAt === undefined ? loadedHtml : editingHtml.current ?? loadedHtml
  useLayoutEffect(() => {
    editingHtml.current = editAccordionAt === undefined ? null : withImages
  }, [editAccordionAt, withImages])

  useEffect(() => {
    if (scrollTo === null || scrollTo === undefined) return
    const block = [...ref.current.querySelectorAll('[data-src]')]
      .find(el => scrollTo < Number(el.dataset.src) + Number(el.dataset.len))
    block?.scrollIntoView({ block: 'center' })
  }, [])

  useEffect(() => () => clearTimeout(tipTimer.current), [])

  // Accordions stay open when the note re-renders (e.g. ticking a checkbox
  // inside one), so remember which ones the reader opened
  useEffect(() => {
    const el = ref.current
    const onToggle = () => {
      openDetails.current = new Set([...el.querySelectorAll('details')].flatMap((d, i) => d.open ? [i] : []))
    }
    el.addEventListener('toggle', onToggle, true)
    return () => el.removeEventListener('toggle', onToggle, true)
  }, [])

  useLayoutEffect(() => {
    ref.current.querySelectorAll('details').forEach((d, i) => { if (openDetails.current.has(i)) d.open = true })
    setCarets([...ref.current.querySelectorAll('.summary-caret')])
    setLinks([...ref.current.querySelectorAll('.link-spot')])
    setDates([...ref.current.querySelectorAll('.date-spot')])
    setGrips([...ref.current.querySelectorAll('.list-grip')])
    setBlockSpots([...ref.current.querySelectorAll('.block-grip')])
    setRowSpots([...ref.current.querySelectorAll('.row-grip')])
    setColumnGripSpots([...ref.current.querySelectorAll('.column-grip')])
    setRowMenuSpots([...ref.current.querySelectorAll('.row-menu')])
    setMenuSpots([...ref.current.querySelectorAll('.item-menu')])
    setTagSpots([...ref.current.querySelectorAll('.tag-spot')])
    setHandles([...ref.current.querySelectorAll('.image-handle')])
    setColumnSpots([...ref.current.querySelectorAll('.table-column')])
    setCellSpots([...ref.current.querySelectorAll('.table-cell')])
    setCountSpots([...ref.current.querySelectorAll('.table-count')])
  }, [withImages])

  const [editorHost, setEditorHost] = useState(null)
  useLayoutEffect(() => {
    if (editAccordionAt === undefined) {
      setEditorHost(null)
      return
    }
    const details = ref.current.querySelector(`details[data-accordion-start="${editAccordionAt}"]`)
    if (!details) return
    const host = document.createElement('div')
    details.before(host)
    details.hidden = true
    setEditorHost(host)
    return () => {
      details.hidden = false
      host.remove()
    }
  }, [editAccordionAt, withImages])

  useEffect(() => { setTableViews({}); setEditingColumn(null) }, [path]) // another note: no filters

  // Each table's sort, { col (its index), dir } or null for Manual (the note's order): saved per note and header row
  // (`tableKeys`: a second table with the same header has its own)
  // (`.folio/tables.json`), or, while that can't be saved, kept while the note is open
  const keys = tableKeys(tables.map(data => data ? data.columns.map(c => c.name) : null))
  // What's kept while the note is open goes by the same key, and how many tables have that header: with one of several alike
  // gone it's dropped, rather than filtering another
  const viewKeys = keys.map(key => key && `${key} of ${keys.filter(k => k?.replace(/ #\d+$/, '') === key.replace(/ #\d+$/, '')).length}`)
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
  }, [withImages, countedKey])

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
      orderOf(t).forEach(r => body.append(rows[r]))
      rows.forEach((tr, r) => {
        tr.hidden = !rowShows(t, r)
      })
      if (rows.every(tr => tr.hidden)) {
        body.insertAdjacentHTML('beforeend', `<tr class="table-filter-empty"><td colspan="${data.columns.length}">No rows match the filters.</td></tr>`)
      }
    })
    placeRowGrips(ref.current)
  }, [withImages, tables, tableViews, sorts])
  useLayoutEffect(() => placeMenus(ref.current), [withImages, menuSpots, tagSpots])
  // Link badges and tags size themselves once drawn (a long link is cut in the middle): the ⋯ follows them
  useLayoutEffect(() => {
    const resizes = new ResizeObserver(() => placeMenus(ref.current))
    ref.current.querySelectorAll('.link-badge, .tag-spot').forEach(el => resizes.observe(el))
    return () => resizes.disconnect()
  }, [links, tagSpots])
  // Rows grow and shrink with the preview's width: their grips follow
  useLayoutEffect(() => {
    const resizes = new ResizeObserver(() => { placeRowGrips(ref.current); placeMenus(ref.current) })
    resizes.observe(ref.current)
    return () => resizes.disconnect()
  }, [])
  // Columns widen with what's drawn in them and move as their table scrolls sideways: their grips follow
  useLayoutEffect(() => {
    const el = ref.current
    const place = () => placeColumnGrips(el)
    const resizes = new ResizeObserver(place)
    columnGripSpots.forEach(spot => resizes.observe(headOf(spot)))
    el.addEventListener('scroll', place, true)
    return () => { resizes.disconnect(); el.removeEventListener('scroll', place, true) }
  }, [columnGripSpots])
  // What's copied from the preview has the spaces kept as written (`keepSpaces`: non-breaking) as plain spaces again
  function copyPlainSpaces(e) {
    const selection = window.getSelection()
    if (!selection?.rangeCount || selection.isCollapsed) return
    const box = document.createElement('div')
    for (let i = 0; i < selection.rangeCount; i++) box.append(selection.getRangeAt(i).cloneContents())
    const plain = s => s.replace(/\u00a0/g, ' ')
    e.preventDefault()
    e.clipboardData.setData('text/plain', plain(selection.toString()))
    e.clipboardData.setData('text/html', plain(box.innerHTML.replace(/&nbsp;/g, ' ')))
  }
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

  // `content` with a table's cells written (`edits`: [{ row, col, text }])
  const writeCells = (t, edits) => {
    const { start, raw } = tables[t].edit
    onChange(content.slice(0, start) + withCells(raw, edits) + content.slice(start + raw.length))
  }
  const setView = (t, edit) => setTableViews(v => ({ ...v, [viewKeys[t]]: edit(v[viewKeys[t]] ?? {}) }))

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

  // The dialog with a column's values (its popover's Edit values): added, ordered, renamed, recolored or removed, also ones no row has
  function columnEditor({ key, c, name }) {
    const t = keys.indexOf(key)
    const column = tables[t]?.columns[c]?.name === name && columnOf(t, c) // else the table changed meanwhile (a sync)
    if (!column?.onReorder) return null
    return (
      <WidgetPropertyEditor
        name={name} colors={{ [name]: column.colors }} scopeName="this table" unit="row" onClose={() => setEditingColumn(null)}
        act={{
          valuesOf: () => column.options, valueCount: (_, v) => column.count(v), addValue: column.onAdd,
          removeValue: (_, v) => column.onRemoveValue(v), editValue: (_, from, to, color) => column.onEditValue(from, to, color),
          reorderValues: (_, values) => column.onReorder(values),
        }}
      />
    )
  }

  // Always up-to-date handler without re-attaching the listener
  linkHandlerRef.current = (e) => {
    const link = e.target.closest('a')
    if (!link?.closest('.editor-preview, .md-inline')) return // the note, or its properties' descriptions (InlineMarkdown)
    const href = link.getAttribute('href')
    if (!href || href.startsWith('#')) return
    e.preventDefault()
    openLink(href, {
      path, files, onOpenFile, onNavigate,
      onBroken: () => {
        clearTimeout(tipTimer.current)
        setBrokenTip({ x: e.clientX, y: e.clientY })
        tipTimer.current = setTimeout(() => setBrokenTip(null), 2000)
      },
    })
  }

  // Capture-phase native listener intercepts link clicks before browser navigation
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const handler = (e) => linkHandlerRef.current(e)
    el.addEventListener('click', handler, true)
    return () => el.removeEventListener('click', handler, true)
  }, [])

  // Markdown offset for a tap: the tapped block, at the tapped word (a date badge: at its date). Before
  // it, date badges count as what's typed, as in the markdown
  function offsetAt(x, y, target, accordion, scope) {
    const block = accordion ?? target.closest('[data-src]')
    if (!block) return content.length
    const start = scope?.start ?? Number(block.dataset.src)
    const end = scope?.end ?? start + Number(block.dataset.len)
    const raw = content.slice(start, end)
    const caret = caretAt(x, y)
    if (!caret || !block.contains(caret.node)) return start
    const date = (caret.node.nodeType === Node.ELEMENT_NODE ? caret.node : caret.node.parentElement)?.closest('.date-spot')
    const before = document.createRange()
    before.setStart(block, 0)
    if (date) before.setEndBefore(date)
    else before.setEnd(caret.node, caret.offset)
    const typed = before.cloneContents()
    typed.querySelectorAll('.date-spot').forEach(s => s.replaceWith(s.dataset.raw))
    const textAfter = date ? date.dataset.raw : caret.node.nodeType === Node.TEXT_NODE ? caret.node.textContent.slice(caret.offset) : ''
    return start + tapOffset(raw, typed.textContent, textAfter)
  }

  function handleClick(e) {
    if (isPortaled(e)) return // a dialog or menu opened from the note
    if (e.target.matches('input[type="checkbox"]')) {
      const offset = Number(e.target.dataset.offset)
      if (onChange && !isNaN(offset)) {
        onChange(withTick(content, offset, e.target.checked))
      }
      return
    }
    if (e.target.closest(OWN_CLICKS)) return // summary opens/closes its accordion
    if (!isDoubleTap(e) || !onDoubleTap) return
    const details = e.target.closest('details[data-accordion-start][data-accordion-end]')
    const scope = details && { start: Number(details.dataset.accordionStart), end: Number(details.dataset.accordionEnd) }
    onDoubleTap(offsetAt(e.clientX, e.clientY, e.target, details, scope), { x: e.clientX, y: e.clientY }, scope)
  }

  // Counted here rather than with dblclick, which iPhones don't send on a
  // double tap; it must run inside the tap so the keyboard opens
  function isDoubleTap(e) {
    const prev = lastTap.current
    const now = { time: e.timeStamp, x: e.clientX, y: e.clientY }
    const double = prev && now.time - prev.time < DOUBLE_TAP_MS
      && Math.hypot(now.x - prev.x, now.y - prev.y) < DOUBLE_TAP_PX
    lastTap.current = double ? null : now
    return double
  }

  return (
    <div
      ref={scrollRef} className={'flex-1 min-h-0 overflow-x-hidden overflow-y-auto'}
      // The empty space under a short note: a double tap edits from its end
      onClick={e => { if (e.target === e.currentTarget && isDoubleTap(e)) onDoubleTap?.(content.length, { x: e.clientX, y: e.clientY }) }}
    >
      {/* What's above the note (its properties, from the front matter at the top of the file): a double tap edits from the start */}
      {children && <div onClick={e => { if (!isPortaled(e) && !e.target.closest('a') && isDoubleTap(e)) onDoubleTap?.(0, { x: e.clientX, y: e.clientY }) }}>{children}</div>}
      <div
        ref={ref}
        className={cn('editor-preview min-w-0 break-words leading-relaxed touch-manipulation [&_img]:max-w-full [&_img]:h-auto [&_img]:rounded-md', 'p-space text-base', accordionEditor && 'editing-accordion')}
        onClick={handleClick}
        onPointerOver={hoverCell}
        onCopy={copyPlainSpaces}
        onPointerLeave={() => { hovered.current.forEach(g => g.removeAttribute('data-hover')); hovered.current = [] }}
        dangerouslySetInnerHTML={{ __html: withImages || '<p class="text-muted-foreground italic">Nothing to preview yet.</p>' }}
      />
      {accordionEditor && editorHost && createPortal(accordionEditor, editorHost)}
      {carets.map((spot, i) => createPortal(<CaretRight />, spot, i))}
      {links.map((spot, i) => {
        const { href, text, kind, path: target } = spot.dataset
        const span = spans[spot.dataset.span]
        return createPortal(
          <LinkBadge href={href} text={text} kind={kind} path={target} {...linkEdits.actions(span, text)} />, spot, `link-${i}`)
      })}
      {dates.map((spot, i) => createPortal(<DateField inline label={spot.dataset.label} onClick={handleClick} {...dateProps(spot, i)} />, spot, `date-${i}`))}
      <DndContext
        sensors={sensors}
        collisionDetection={otherOfKind}
        onDragStart={e => setGhost(ghostHtml(e.active.data.current.item))}
        onDragMove={e => setDrop(e.over && e.over.id !== e.active.id ? { id: e.over.id, side: dropAfter(e) ? 'after' : 'before' } : null)}
        onDragCancel={() => { setDrop(null); setGhost(null) }}
        onDragEnd={e => {
          setDrop(null)
          setGhost(null)
          if (!e.over) return
          if (String(e.active.id).startsWith(`${ROW}:`)) return dropRow(e.active, e.over, dropAfter(e))
          if (isColumn(e.active)) return dropColumn(e.active, e.over, dropAfter(e))
          const moved = dropped(content, lists, blocks, e.active, e.over, dropAfter(e))
          if (moved !== content) onChange(moved)
        }}
      >
        {blockSpots.map(spot => {
          const id = `${BLOCKS}:${spot.dataset.item}`
          return createPortal(<ListGrip spot={spot} id={id} drop={drop?.id === id ? drop.side : null} />, spot, `block-${spot.dataset.item}`)
        })}
        {rowSpots.map(spot => {
          const id = `${ROW}:${spot.dataset.table}:${spot.dataset.row}`
          return createPortal(<ListGrip spot={spot} item={rowOf(spot)} id={id} drop={drop?.id === id ? drop.side : null} />, spot, `row-${id}`)
        })}
        {columnGripSpots.map(spot => {
          const id = `${COLUMN}:${spot.dataset.table}:${spot.dataset.col}`
          const head = headOf(spot)
          return createPortal(<ListGrip sideways spot={spot} item={head} marked={columnCells(head)} id={id} drop={drop?.id === id ? drop.side : null} />, spot, id)
        })}
        {grips.map(spot => {
          const id = `${spot.dataset.list}:${spot.dataset.item}`
          return createPortal(<ListGrip spot={spot} id={id} drop={drop?.id === id ? drop.side : null} />, spot, `grip-${id}`)
        })}
        <DragOverlay modifiers={[alongAxis]} dropAnimation={null}>
          {ghost && <div className="editor-preview drag-ghost leading-relaxed text-base" dangerouslySetInnerHTML={{ __html: ghost }} />}
        </DragOverlay>
      </DndContext>
      {menuSpots.map(spot => {
        const { list, item, block } = spot.dataset
        if (block !== undefined) {
          const noun = blockNoun(spot.parentElement)
          const t = noun === 'table' ? spot.parentElement.querySelector('.table-counts .table-count')?.dataset.table : undefined
          return createPortal(
            <BlockMenu noun={noun} removes={noun === 'heading' ? 'Everything under it, down to the next heading of its level or higher, goes with it.' : undefined}
              extra={tables[t] && tableSettings.onCounts && <CountSubmenu columns={tables[t].columns.map((c, i) => ({ ...c, values: OPTION_TYPES.includes(c.type) ? columnOf(t, i).options : [] }))} counted={counted[t]} onChange={rules => setCounts(t, rules)} />}
              onRemove={() => onChange(removeBlock(content, blocks, Number(block)))} />,
            spot, `menu-block-${block}`)
        }
        const target = lists[list]?.items[item]
        if (!target) return null
        return createPortal(
          <BlockMenu
            noun="item" removes={spot.parentElement.querySelector('ul, ol') ? 'Its sub-items go with it.' : undefined}
            extra={<TagSubmenu tags={noteTags(content)} current={itemTag(content, target.start)} onSelect={tag => onChange(withItemTag(content, target.start, tag))} />}
            onUnflag={itemTag(content, target.start) ? () => onChange(withItemTag(content, target.start, null)) : undefined}
            onRemove={() => onChange(removeListItem(content, lists, [Number(list), Number(item)]))}
          />, spot, `menu-${list}-${item}`)
      })}
      {rowMenuSpots.map(spot => {
        const { table: t, row } = spot.dataset
        if (!tables[t]?.edit) return null
        return createPortal(
          <BlockMenu noun="row" onRemove={() => { const now = latest.current; const edit = now.tables[t]?.edit; if (edit) now.onChange(now.content.slice(0, edit.start) + withoutRow(edit.raw, Number(row)) + now.content.slice(edit.start + edit.raw.length)) }} />,
          spot, `menu-row-${t}-${row}`)
      })}
      {tagSpots.map((spot, i) => createPortal(<Badge inline tone={spot.dataset.tag === 'Important' ? 'var(--destructive)' : 'var(--success)'} className="mr-space-xs">{spot.dataset.tag}</Badge>, spot, `tag-${i}`))}
      {columnSpots.map(spot => {
        const { table: t, col: c } = spot.dataset
        const col = tables[t]?.columns[c]
        if (!col) return null
        const view = viewOf(t)
        const column = columnOf(t, c)
        return createPortal(
          <TableColumn
            name={col.name} type={col.type} detected={col.detected} picked={col.picked}
            onType={tableSettings.onType && (type => { tableSettings.onType(path, col.name, type); setView(t, v => ({ ...v, filters: { ...v.filters, [c]: null } })) })}
            columns={tables[t].columns} col={Number(c)} sort={sorts[t]} onSort={sort => setSort(t, sort)}
            filter={view.filters?.[c]} onFilter={f => setView(t, v => ({ ...v, filters: { ...v.filters, [c]: f } }))}
            values={OPTION_TYPES.includes(col.type) ? column.options.map(value => ({ value, count: column.count(value) })) : []}
            onEditValues={column.onReorder && (() => setEditingColumn({ key: keys[t], c, name: col.name }))}
          />, spot, `column-${t}-${c}`)
      })}
      {cellSpots.map(spot => {
        const { table: t, row: r, col: c } = spot.dataset
        const col = tables[t]?.columns[c]
        if (!col) return null
        const column = columnOf(t, c)
        return createPortal(
          <TableCell
            type={col.type} name={col.name} text={tables[t].texts[r][c] ?? ''} column={column}
            onChange={onChange && tables[t].edit ? text => { writeCells(t, [{ row: Number(r), col: Number(c), text }]); column.onWrite(text) } : undefined}
          />, spot, `cell-${t}-${r}-${c}`)
      })}
      {countSpots.map(spot => {
        const { table: t, col: c } = spot.dataset
        const col = tables[t]?.columns[c]
        if (!col || !counted[t][col.name]) return null
        const { done, total } = columnCount(col.type, tables[t].texts.filter((_, r) => rowShows(t, r)).map(r => r[c] ?? ''), counted[t][col.name])
        return createPortal(<ProgressRing done={done} total={total} label={`${done} of ${total}: ${countLabel(col.type, counted[t][col.name])}`} />, spot, `count-${t}-${c}`)
      })}
      {handles.map(spot => createPortal(
        <ImageHandle spot={spot} onResize={width => onChange(withImageWidth(content, imageSpans(content)[Number(spot.dataset.image)], width))} />, spot, `image-${spot.dataset.image}`))}
      {linkEdits.dialogs}
      {editingColumn && columnEditor(editingColumn)}
      {footer}
      {brokenTip && (
        <div
          className="fixed z-50 rounded-sm border border-border bg-popover text-foreground text-sm px-space-sm py-space-xs shadow-md pointer-events-none -translate-x-1/2 -translate-y-full"
          style={{ left: brokenTip.x, top: brokenTip.y - 6 }}
        >
          Link is broken
        </div>
      )}
    </div>
  )
})

export default MarkdownPreview
