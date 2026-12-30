import { escapeCell, unescapeCell } from './tables.js'

// A part of a note edited in its place in the preview, the rest of the note untouched: an accordion, or one cell of a table.
// `scope`: { start, end } (the part's markdown in `content`) and, for a cell, `cell` ({ table, row, col }: where it is in the
// preview) with `before` and `after`, what stands around it once it's written (lib/tables.js `tableCell`)
export const notePart = (content, scope) => ({ before: content.slice(0, scope.start), after: content.slice(scope.end), ...scope, original: content })

// The part's markdown in `content` and where it starts; null when what's around it is no longer what it was (a sync)
function spanOf({ before, after, original, start, end }, content) {
  if (content === original) return { at: start, raw: content.slice(start, end) }
  if (content.length < before.length + after.length || !content.startsWith(before) || !content.endsWith(after)) return null
  return { at: before.length, raw: content.slice(before.length, content.length - after.length) }
}

const read = (part, raw) => part.cell ? unescapeCell(raw) : raw

// The part's text in `content`, as edited (a cell's `|` as typed); null when it can't be told anymore
export function partText(part, content) {
  const span = spanOf(part, content)
  return span && read(part, span.raw)
}

// The note with the part's text written
export const withPartText = (part, text) => part.before + (part.cell ? escapeCell(text) : text) + part.after

// Where the note's offset `offset` is in the part's text
export function partOffset(part, content, offset) {
  const span = spanOf(part, content)
  return span ? read(part, span.raw.slice(0, Math.max(0, offset - span.at))).length : 0
}
