import { renderBlocks } from './markdown.js'
import { linkSpots } from './previewLinks.js'
import { safeHtml } from './sanitize.js'

// A table cell's text as read: its link and date badges' spots count as what they show
export function cellText(cell) {
  const copy = cell.cloneNode(true)
  copy.querySelectorAll('.link-spot').forEach(s => s.replaceWith(s.dataset.text ?? ''))
  copy.querySelectorAll('.date-spot').forEach(s => s.replaceWith(s.dataset.label ?? ''))
  return copy.textContent.trim()
}

// A rendered table's header cells and body rows, or null for one without either (no types, sort or counts)
export function tableParts(table) {
  const heads = [...(table.tHead?.rows[0]?.cells ?? [])]
  const rows = [...(table.tBodies[0]?.rows ?? [])]
  return heads.length && rows.length ? { heads, rows } : null
}

// The tables of a note's text as its preview reads them: [{ names, rows: each body row's cells' text }], null for one left out
export function noteTables(text) {
  const tpl = document.createElement('template')
  tpl.innerHTML = safeHtml(renderBlocks(text))
  linkSpots(tpl.content, '', {}, [])
  return [...tpl.content.querySelectorAll('table')].map(table => {
    const parts = tableParts(table)
    return parts && { names: parts.heads.map(cellText), rows: parts.rows.map(tr => [...tr.cells].map(cellText)) }
  })
}
