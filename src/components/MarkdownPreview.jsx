import { useMemo, useEffect, useLayoutEffect, useRef, useState, forwardRef, useImperativeHandle } from 'react'
import { safeHtml } from '../lib/sanitize.js'
import { frontMatter, titleHeadingSpan } from '../lib/frontmatter.js'
import { renderBlocks, keptSpaces, tapOffset, taskOffsets, resolveImage, linkSpans, splitImageAlt, imageSpans, withImageWidth, listsIn, moveListItem, moveBlock, firstWord, removeListItem, removeBlock, withTick, itemTag, withItemTag, noteTags } from '../lib/markdown.js'
import { useRepoImages } from '../hooks/useRepoImages.js'
import { linkSpots, openLink } from '../lib/previewLinks.js'
import { cn, isPortaled } from '../lib/utils.js'
import { CaretRight, ColumnsPlusRight, RowsPlusBottom } from '@phosphor-icons/react'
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
import NoteTables from './NoteTables.jsx'
import CountSubmenu from './CountSubmenu.jsx'
import { DropdownMenuItem } from './ui/dropdown-menu.jsx'
import { rowGrips, rowOf, headOf, columnCells, placeRowGrips, tableColumns, OPTION_TYPES } from '../lib/tablePreview.js'
import { tableCell, HEAD } from '../lib/tables.js'
import { useTableViews, usePickedColumns } from '../hooks/useTableViews.js'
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

// `content` with what was dragged (`active`, a block or a list item; a table's row or column is useTableViews' `dropRow`, `dropColumn`) moved
// next to what it was dropped on (`over`)
function dropped(content, lists, blocks, active, over, after) {
  const [kind, from] = String(active.id).split(':')
  const [, to] = String(over.id).split(':')
  if (kind === BLOCKS) {
    return moveBlock(content, blocks, Number(from), Number(to) + (after ? 1 : 0))
  }
  return moveListItem(content, lists, [Number(kind), Number(from)], String(over.id).split(':').map(Number), after)
}

// <img> elements in `root` that show repo files: [img, repo path]
const repoImages = (root, notePath) => [...root.querySelectorAll('img')]
  .map(img => [img, resolveImage(notePath, img.getAttribute('src'))])
  .filter(([, repoPath]) => repoPath !== null)

// Rendered note, read-only apart from task checkboxes, links' Edit link / Remove and dragging
// list items, and the note's blocks, into another order (with `onChange`). Double-tapping (or
// double-clicking) text calls onDoubleTap with the markdown offset of the (and, second, where on the screen: { x, y })
// tapped word (empty space: the end of the note), and third, inside an accordion or a table's cell, that part alone ({ start, end },
// lib/notePart.js). `editing`: such a part being edited, `partEditor` shown in its place. `marks` ({ offset: 'added' | 'removed' }, lib/versions.js
// `diffNote`): the blocks starting there are colored as added or removed (a version's changes). `hideTitle`: the
// "# heading" the note's title comes from isn't shown (`titleHeadingSpan`: its title shows above it already).
// On mount, scrolls the block holding `scrollTo` (a markdown
// offset) into view. The ref's
// visibleOffset() is the markdown offset of the first block on screen, where
// editing starts. `children` (its properties) render above the note, or under its heading when they're written there
// (a double tap on them edits from where they start) and `footer` below it; both scroll with it.
const MarkdownPreview = forwardRef(function MarkdownPreview({ content, path, files, marks, hideTitle, scrollTo, accordionState, editing, partEditor, onDoubleTap, onChange, onOpenFile, onNavigate, footer, children }, handle) {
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
  const [menuSpots, setMenuSpots] = useState([]) // list items' and blocks' spots for BlockMenu
  const [tagSpots, setTagSpots] = useState([]) // each ==tag=='s spot
  const [handles, setHandles] = useState([]) // image spots for ImageHandle
  const picked = usePickedColumns(path)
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
  const propsAt = useMemo(() => frontMatter(content)?.start ?? 0, [content])
  const underTitle = propsAt > 0 && !hideTitle
  // One element for good, moved into each new render's spot, so a popover opened from a property stays open as it changes
  const [propsHost] = useState(() => Object.assign(document.createElement('div'), { className: 'properties' }))
  const linkEdits = useLinkEdits(content, onChange)
  const dateProps = useDateEdits(content, onChange)
  const [html, imagePaths, lists, blocks, tables] = useMemo(() => {
    const sanitized = safeHtml(renderBlocks(content, hideTitle ? titleHeadingSpan(content) : null))
    const tpl = document.createElement('template')
    tpl.innerHTML = sanitized
    if (underTitle) tpl.content.firstElementChild.insertAdjacentHTML('afterend', '<div class="properties-spot"></div>')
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
  }, [content, path, files, spans, Boolean(onChange), picked, marks, hideTitle, underTitle])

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
  const withImages = !editing ? loadedHtml : editingHtml.current ?? loadedHtml
  useLayoutEffect(() => {
    editingHtml.current = !editing ? null : withImages
  }, [editing, withImages])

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
    setMenuSpots([...ref.current.querySelectorAll('.item-menu')])
    setTagSpots([...ref.current.querySelectorAll('.tag-spot')])
    setHandles([...ref.current.querySelectorAll('.image-handle')])
  }, [withImages])

  // After the spots above are collected: the properties' own links and dates aren't the note's
  useLayoutEffect(() => { ref.current.querySelector('.properties-spot')?.append(propsHost) }, [withImages])

  const [editorHost, setEditorHost] = useState(null)
  useLayoutEffect(() => {
    if (!editing) {
      setEditorHost(null)
      return
    }
    if (editing.cell) {
      // In the cell, whose content stays, hidden, in its place: what's drawn into it (badges, a column's button) comes back
      const { table, row, col } = editing.cell
      const tr = ref.current.querySelectorAll('table')[table]?.querySelector(row === HEAD ? 'thead > tr' : `tbody > tr[data-row="${row}"]`)
      const cell = tr?.cells[col]
      if (!cell) return
      const shown = document.createElement('span')
      const host = document.createElement('div')
      shown.hidden = true
      shown.append(...cell.childNodes)
      cell.append(shown, host)
      cell.classList.add('editing-cell')
      setEditorHost(host)
      return () => {
        cell.classList.remove('editing-cell')
        host.remove()
        shown.replaceWith(...shown.childNodes)
      }
    }
    const details = ref.current.querySelector(`details[data-accordion-start="${editing.start}"]`)
    if (!details) return
    const host = document.createElement('div')
    details.before(host)
    details.hidden = true
    setEditorHost(host)
    return () => {
      details.hidden = false
      host.remove()
    }
  }, [editing, withImages])

  const tableViews = useTableViews({ ref, html: withImages, tables, picked, path, content, onChange })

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
  function offsetAt(x, y, target, part, scope) {
    const block = part ?? target.closest('[data-src]')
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

  // A table's cell as what a double tap edits alone (lib/notePart.js); null in a table that doesn't line up with its
  // markdown (in a quote, a list or an accordion)
  function cellScope(td) {
    const table = [...ref.current.querySelectorAll('table')].indexOf(td.closest('table'))
    const edit = tables[table]?.edit
    const row = td.parentElement.dataset.row === undefined ? HEAD : Number(td.parentElement.dataset.row)
    const found = edit && tableCell(edit.raw, row, td.cellIndex)
    if (!found) return null
    return {
      start: edit.start + found.start, end: edit.start + found.end,
      before: content.slice(0, edit.start) + found.before, after: found.after + content.slice(edit.start + edit.raw.length),
      cell: { table, row, col: td.cellIndex },
    }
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
    const td = e.target.closest('th, td')
    const cell = td && cellScope(td)
    if (cell) return onDoubleTap(offsetAt(e.clientX, e.clientY, e.target, td, cell), { x: e.clientX, y: e.clientY }, cell)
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

  const properties = children && <div onClick={e => { if (!isPortaled(e) && !e.target.closest('a') && isDoubleTap(e)) onDoubleTap?.(propsAt, { x: e.clientX, y: e.clientY }) }}>{children}</div>

  return (
    <div
      ref={scrollRef} className={'flex-1 min-h-0 overflow-x-hidden overflow-y-auto'}
      // The empty space under a short note: a double tap edits from its end
      onClick={e => { if (e.target === e.currentTarget && isDoubleTap(e)) onDoubleTap?.(content.length, { x: e.clientX, y: e.clientY }) }}
    >
      {/* The note's properties: above it, or under its heading (propsHost, in its `.properties-spot`) */}
      {underTitle ? createPortal(properties, propsHost) : properties && <div className="px-space pt-space has-[>:empty]:hidden">{properties}</div>}
      <div
        ref={ref}
        className={cn('editor-preview min-w-0 break-words leading-relaxed touch-manipulation [&_img]:max-w-full [&_img]:h-auto [&_img]:rounded-md', 'p-space text-base', partEditor && 'editing-part')}
        onClick={handleClick}
        {...tableViews.hover}
        onCopy={copyPlainSpaces}
        dangerouslySetInnerHTML={{ __html: withImages || '<p class="text-muted-foreground italic">Nothing to preview yet.</p>' }}
      />
      {partEditor && editorHost && createPortal(partEditor, editorHost)}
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
          if (String(e.active.id).startsWith(`${ROW}:`)) return tableViews.dropRow(e.active, e.over, dropAfter(e))
          if (isColumn(e.active)) return tableViews.dropColumn(e.active, e.over, dropAfter(e))
          const moved = dropped(content, lists, blocks, e.active, e.over, dropAfter(e))
          if (moved !== content) onChange(moved)
        }}
      >
        {blockSpots.map(spot => {
          const id = `${BLOCKS}:${spot.dataset.item}`
          return createPortal(<ListGrip spot={spot} id={id} drop={drop?.id === id ? drop.side : null} />, spot, `block-${spot.dataset.item}`)
        })}
        {tableViews.spots.rowGrips.map(spot => {
          const id = `${ROW}:${spot.dataset.table}:${spot.dataset.row}`
          return createPortal(<ListGrip spot={spot} item={rowOf(spot)} id={id} drop={drop?.id === id ? drop.side : null} />, spot, `row-${id}`)
        })}
        {tableViews.spots.columnGrips.map(spot => {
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
          const t = noun === 'table' ? Number(spot.parentElement.querySelector('table').dataset.table) : -1
          return createPortal(
            <BlockMenu noun={noun} removes={noun === 'heading' ? 'Everything under it, down to the next heading of its level or higher, goes with it.' : undefined}
              extra={t >= 0 && <>
                <DropdownMenuItem onSelect={() => tableViews.addRow(t, blocks[block])}><RowsPlusBottom /> New row</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => tableViews.addColumn(t, blocks[block])}><ColumnsPlusRight /> New column</DropdownMenuItem>
                {tables[t] && tableViews.setCounts && <CountSubmenu columns={tables[t].columns.map((c, i) => ({ ...c, values: OPTION_TYPES.includes(c.type) ? tableViews.columnOf(t, i).options : [] }))} counted={tableViews.counted[t]} onChange={rules => tableViews.setCounts(t, rules)} />}
              </>}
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
      {tagSpots.map((spot, i) => createPortal(<Badge inline tone={spot.dataset.tag === 'Important' ? 'var(--destructive)' : 'var(--success)'} className="mr-space-xs">{spot.dataset.tag}</Badge>, spot, `tag-${i}`))}
      {handles.map(spot => createPortal(
        <ImageHandle spot={spot} onResize={width => onChange(withImageWidth(content, imageSpans(content)[Number(spot.dataset.image)], width))} />, spot, `image-${spot.dataset.image}`))}
      {linkEdits.dialogs}
      <NoteTables tables={tables} views={tableViews} onChange={onChange} />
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
