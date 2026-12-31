// A note's markdown tables in the preview: each column has a type, which says how its cells show, sort and filter, and
// how a cell changed from the preview is written back into the note. The cells' text stays the content (in the note);
// a type picked for a column is only how Folio shows it, kept in `.folio/tables.json`:
//   { "tables": { "Notes/Tasks.md": { "Status": { "type": "select", "colors": { "Done": 3 }, "options": ["Todo", "Done"] } } },
//     "sorts": { "Notes/Tasks.md": { "Status | Task": { "col": "Status", "dir": "asc" } } },
//     "counts": { "Notes/Tasks.md": { "Status | Task": { "Status": { "values": ["Done"] } } } } }
// per note, per column name (every table of the note with a column of that name); `options`: a select's or multi-select's
// values in the user's order, offered even while no row has them, and the order the column sorts in; a table's sort, and the columns its
// count line counts with what counts in each (`columnCount`), per note and header row.
// Without a picked type, a column gets the one its cells look like (`detectType`); deleting .folio only brings those
// back, and every table's rows in the note's order (Manual).

import { valueDate } from './markdown.js'
import { PROPERTY_COLORS } from './frontmatter.js'
import { movedMap, removedMap } from './pathMap.js'
import { byOrder, inOrder } from './propertySort.js'

export const TABLES_PATH = '.folio/tables.json'

// [type, label] in the order the Type menu lists them
export const COLUMN_TYPES = [
  ['text', 'Text'], ['number', 'Number'], ['select', 'Select'], ['multi', 'Multi-select'],
  ['date', 'Date'], ['checkbox', 'Checkbox'], ['link', 'Link'],
]
const TYPES = new Set(COLUMN_TYPES.map(([t]) => t))
export const typeLabel = type => COLUMN_TYPES.find(([t]) => t === type)?.[1] ?? 'Text'

// --- Settings ---

// The settings a file's text holds, { columns, sorts, counts }: empty for no file (undefined), null for text that can't be read
// (never saved over)
export function parseTables(text) {
  if (text === undefined) return { columns: {}, sorts: {}, counts: {} }
  try {
    const data = JSON.parse(text)
    const tables = data?.tables ?? {}
    if (!isMap(tables)) return null
    const columns = {}
    for (const [path, cols] of Object.entries(tables)) {
      if (!isMap(cols)) continue
      const kept = {}
      for (const [name, col] of Object.entries(cols)) {
        if (!col || typeof col !== 'object') continue
        const c = {}
        if (TYPES.has(col.type)) c.type = col.type
        const colors = Object.entries(col.colors ?? {}).filter(([, n]) => Number.isInteger(n) && n >= 0 && n < PROPERTY_COLORS)
        if (colors.length) c.colors = Object.fromEntries(colors)
        const options = Array.isArray(col.options) ? [...new Set(col.options.filter(v => typeof v === 'string' && v.trim()))] : []
        if (options.length) c.options = options
        if (Object.keys(c).length) kept[name] = c
      }
      if (Object.keys(kept).length) columns[path] = kept
    }
    const sorts = {}
    for (const [path, byHeader] of Object.entries(isMap(data?.sorts) ? data.sorts : {})) {
      if (!isMap(byHeader)) continue
      const kept = Object.fromEntries(Object.entries(byHeader).filter(([, v]) => typeof v?.col === 'string' && DIRS.has(v.dir)).map(([h, v]) => [orderedKey(h), { col: v.col, dir: v.dir }]))
      if (Object.keys(kept).length) sorts[path] = kept
    }
    const counts = {}
    for (const [path, byHeader] of Object.entries(isMap(data?.counts) ? data.counts : {})) {
      if (!isMap(byHeader)) continue
      const kept = Object.fromEntries(Object.entries(byHeader)
        .map(([h, rules]) => [h, parseRules(rules)])
        .filter(([, rules]) => Object.keys(rules).length))
      if (Object.keys(kept).length) counts[path] = kept
    }
    return { columns, sorts, counts }
  } catch {
    return null
  }
}

// A table's counted columns, { name: rule }; the first ones saved were a list of names, each counting what's checked or filled in.
// A rule that can't be read counts that too
function parseRules(rules) {
  if (Array.isArray(rules)) return Object.fromEntries(rules.filter(n => typeof n === 'string').map(n => [n, true]))
  if (!isMap(rules)) return {}
  return Object.fromEntries(Object.entries(rules).filter(([, r]) => r).map(([name, r]) => [name, parseRule(r)]))
}

const isDay = d => isMap(d) && [d.year, d.month, d.day].every(Number.isInteger)
function parseRule(r) {
  if (r === 'open') return r
  if (!isMap(r)) return true
  const rule = {}
  const values = Array.isArray(r.values) ? r.values.filter(v => typeof v === 'string') : []
  if (values.length) rule.values = values
  for (const k of ['min', 'max']) if (bound(r[k]) !== null) rule[k] = String(r[k])
  for (const k of ['from', 'to']) if (isDay(r[k])) rule[k] = r[k]
  return Object.keys(rule).length ? rule : true
}

const isMap = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v)
const DIRS = new Set(['asc', 'desc'])
const sorted = obj => Object.fromEntries(Object.entries(obj).sort(([a], [b]) => a.localeCompare(b)))
export const serializeTables = ({ columns, sorts, counts }) => JSON.stringify({
  tables: sorted(columns),
  ...(Object.keys(sorts).length && { sorts: sorted(sorts) }),
  ...(Object.keys(counts).length && { counts: sorted(counts) }),
}, null, 2) + '\n'

// `settings` with `edit(column settings) => settings` applied to `path`'s column `name`; empty ones are dropped
function withColumn(settings, path, name, edit) {
  const { columns: tables } = settings
  const col = edit({ ...tables[path]?.[name] })
  const columns = { ...tables[path], [name]: col }
  if (!col.type) delete col.type
  if (col.colors && !Object.keys(col.colors).length) delete col.colors
  if (!col.options?.length) delete col.options
  if (!Object.keys(col).length) delete columns[name]
  const out = { ...tables, [path]: columns }
  if (!Object.keys(columns).length) delete out[path]
  return { ...settings, columns: out }
}

// `type` picked for the column (null: back to the one its cells look like)
export const withColumnType = (settings, path, name, type) => withColumn(settings, path, name, c => ({ ...c, type: type ?? undefined }))

// `color` picked for one of the column's values
export const withValueColor = (settings, path, name, value, color) =>
  withColumn(settings, path, name, c => ({ ...c, colors: { ...c.colors, [value]: color } }))

// The column's values set to `options`, in that order. Its type is kept from then on (`type`: the one it shows as), so a
// table without any of them yet still offers them
export const withColumnOptions = (settings, path, name, type, options) =>
  withColumn(settings, path, name, c => ({ ...c, type: c.type ?? type, options }))

// A table of a note is told apart from the note's others by its header row: its column names (a `|` in one escaped, so
// names never run together), in A–Z order whatever theirs, so a table keeps its sort when its columns are reordered
export const headerKey = names => names.map(n => n.replace(/\|/g, '\\|')).sort().join(' | ')

// A saved table's key in that order: older files have the names as the header row had them
function orderedKey(key) {
  const [, names, nth] = key.match(/^(.*?)( #\d+)?$/s)
  return names.split(' | ').sort().join(' | ') + (nth ?? '')
}

// Each of a note's tables' keys (`headers`: each table's column names, null for one left out): its headerKey, and for a
// second or later table with the same header ' #2', ' #3'…, so tables alike keep sorts of their own
export function tableKeys(headers) {
  const seen = {}
  return headers.map(names => {
    if (!names) return null
    const key = headerKey(names)
    seen[key] = (seen[key] ?? 0) + 1
    return seen[key] > 1 ? `${key} #${seen[key]}` : key
  })
}

// How a table (`header`: headerKey) is sorted: { col: a column's name, dir } (Sort in its column's menu), or null for
// Manual, its rows in the note's order. A table whose header no longer has that column shows Manual
export const sortOf = (settings, path, header) => settings?.sorts[path]?.[header] ?? null
export const withTableSort = (settings, path, header, sort) => withTableSetting(settings, 'sorts', path, header, sort)

// The columns a table's count line counts, { name: rule } (`columnCount`); none: the table has no count line
export const countsOf = (settings, path, header) => settings?.counts[path]?.[header] ?? {}
export const withTableCounts = (settings, path, header, rules) => withTableSetting(settings, 'counts', path, header, Object.keys(rules).length ? rules : null)

// `settings` with a table's `value` in `kind` ('sorts' or 'counts'); null takes it out
function withTableSetting(settings, kind, path, header, value) {
  const byHeader = { ...settings[kind][path], [header]: value }
  if (!value) delete byHeader[header]
  const map = { ...settings[kind], [path]: byHeader }
  if (!Object.keys(byHeader).length) delete map[path]
  return { ...settings, [kind]: map }
}

// The settings follow their note when it moves, and go with it when it's deleted
const eachMap = (s, edit) => ({ columns: edit(s.columns), sorts: edit(s.sorts), counts: edit(s.counts) })
export const movedTables = (s, from, to, isDir) => eachMap(s, map => movedMap(map, from, to, isDir))
// A copy of the note `from` at `to` starts with the same settings
export const copiedTables = (s, from, to) => eachMap(s, map => map[from] ? { ...map, [to]: map[from] } : map)
export const removedTables = (s, path, isDir) => eachMap(s, map => removedMap(map, path, isDir))

// --- Values ---

const CHECKED = new Set(['x', '✓', '✔', '☑', 'yes', 'true', '[x]', 'y'])
const UNCHECKED = new Set(['', 'no', 'false', '[ ]', '☐', 'n'])
export const isChecked = text => CHECKED.has(text.trim().toLowerCase())

// A cell's number: "1,234.5", "12%", "$40", "3,5" (a decimal comma); null when it isn't one
export function parseNumber(text) {
  let t = text.trim().replace(/^[$€£¥]\s*|\s*[$€£¥%]$/g, '').replace(/\s/g, '')
  if (/^[-+]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) t = t.replace(/,/g, '')
  else if (/^[-+]?\d+,\d+$/.test(t)) t = t.replace(',', '.')
  return /^[-+]?(\d+\.?\d*|\.\d+)$/.test(t) ? Number(t) : null
}

// A multi-select cell's values: its text split at commas
export const cellValues = text => text.split(',').map(v => v.trim()).filter(Boolean)

// A cell's value for its type: text (text, link, select), a list (multi), a number or null, a date or null, true / false
export function cellValue(type, text) {
  switch (type) {
    case 'multi': return cellValues(text)
    case 'number': return parseNumber(text)
    case 'date': return valueDate(text)
    case 'checkbox': return isChecked(text)
    default: return text.trim()
  }
}

// What a table's count line counts in a column of `type`: `rule` is a filter (`cellPasses`: some of its values, a range,
// 'open' for not checked), or true: what's checked (a checkbox's) or filled in (any other type's). One that isn't for
// this type (picked before the type changed), or filters nothing, is true
export function countRule(type, rule) {
  const fits = {
    select: rule?.values, multi: rule?.values, checkbox: rule === 'open',
    number: 'min' in Object(rule) || 'max' in Object(rule), date: rule?.from || rule?.to,
  }[type]
  return fits && isFiltering(rule) ? rule : true
}

// How many of a column's cells (`texts`, in the rows shown) its rule counts, out of all of them
export function columnCount(type, texts, rule) {
  const r = countRule(type, rule)
  const counts = r !== true ? t => cellPasses(type, t, r) : type === 'checkbox' ? isChecked : t => t.trim()
  return { done: texts.filter(counts).length, total: texts.length }
}

// A table's counted columns with column `name` counting `rule` (null: not counted)
export function withRule(rules, name, rule) {
  const out = { ...rules, [name]: rule }
  if (!rule) delete out[name]
  return out
}

// A table's counted columns once `from`, a value of column `name`, is renamed to `to`, or removed (null): a column left
// with no value to count is no longer counted
export function countsWithValue(rules, name, from, to) {
  const values = rules[name]?.values
  if (!values?.includes(from)) return rules
  const kept = [...new Set(values.map(v => v === from ? to : v).filter(v => v !== null))]
  return withRule(rules, name, kept.length ? { values: kept } : null)
}

// The text a ticked or cleared checkbox writes, in the column's own words (yes / no, true / false, [x] / [ ], or a mark
// and nothing)
export function checkboxText(texts, checked) {
  const used = texts.map(t => t.trim().toLowerCase())
  const pair = [['yes', 'no'], ['true', 'false'], ['[x]', '[ ]'], ['y', 'n']].find(p => used.some(u => p.includes(u)))
  if (pair) return checked ? pair[0] : pair[1]
  return checked ? (texts.map(t => t.trim()).find(t => CHECKED.has(t.toLowerCase())) || 'x') : ''
}

// A value short enough to be a choice: up to 40 characters and 5 words
const short = v => v.length <= 40 && v.split(/\s+/).length <= 5

// The type a column's cells (`cells`: [{ text, link }], `link` when the cell is only a link) look like
export function detectType(cells) {
  const filled = cells.filter(c => c.text.trim())
  if (!filled.length) return 'text'
  const texts = filled.map(c => c.text.trim())
  if (texts.every(t => CHECKED.has(t.toLowerCase()) || UNCHECKED.has(t.toLowerCase())) && texts.some(t => CHECKED.has(t.toLowerCase()))) return 'checkbox'
  if (texts.every(t => parseNumber(t) !== null)) return 'number'
  if (texts.every(t => valueDate(t))) return 'date'
  if (filled.every(c => c.link)) return 'link'
  if (filled.length < 2) return 'text'
  if (texts.some(t => t.includes(','))) {
    const lists = texts.map(cellValues)
    const all = lists.flat()
    if (all.every(short) && new Set(all).size < all.length) return 'multi'
    return 'text'
  }
  return texts.every(short) && new Set(texts).size < texts.length ? 'select' : 'text'
}

// The values a select or multi-select column offers: its saved `options`, in their order, then any others its cells have, A–Z
export const columnValues = (type, texts, options = []) => {
  const used = texts.flatMap(t => type === 'multi' ? cellValues(t) : [t.trim()]).filter(Boolean).sort((a, b) => a.localeCompare(b))
  return inOrder([...new Set([...options, ...used])], options)
}

// --- Sorting and filtering (while the note is open, never saved) ---

const dateKey = d => d ? ((d.year * 100 + d.month) * 100 + d.day) * 10000 + (d.hour ?? 0) * 100 + (d.minute ?? 0) : null

// How a column of `type` sorts: [label of ascending, label of descending]
export const SORT_LABELS = {
  text: ['A–Z', 'Z–A'], link: ['A–Z', 'Z–A'], select: ['A–Z', 'Z–A'], multi: ['A–Z', 'Z–A'],
  number: ['1–9', '9–1'], date: ['Oldest', 'Newest'], checkbox: ['Not checked first', 'Checked first'],
}

// The same for a table's column ({ type, ordered }), `ordered`: its values have an order of their own (`options`)
export const sortLabels = ({ type, ordered }) => ordered ? ['First to last', 'Last to first'] : SORT_LABELS[type]

// How two cells' values (lists) compare in the order of `options`: by their first values in it, then the next ones
function compareLists(options) {
  const compare = byOrder(options)
  return (a, b) => {
    for (let i = 0; i < Math.min(a.length, b.length); i++) {
      const c = compare(a[i], b[i])
      if (c) return c
    }
    return a.length - b.length
  }
}

// The rows' order (indexes into `texts`, each row's cell in the column) sorted by the column, `dir` 'asc' or 'desc';
// empty cells last either way, ties keep their order. With `options` a select or multi-select sorts in their order
export function sortedRows(type, texts, dir, options) {
  const ranked = options?.length && (type === 'select' || type === 'multi') ? compareLists(options) : null
  const key = text => {
    const v = cellValue(type, text)
    if (ranked) return v.length ? [v].flat().sort(byOrder(options)) : null
    if (type === 'number') return v
    if (type === 'date') return dateKey(v)
    if (type === 'checkbox') return v ? 1 : 0
    if (type === 'multi') return v.length ? v.join(', ') : null
    return v || null
  }
  const keys = texts.map(key)
  const sign = dir === 'desc' ? -1 : 1
  return texts.map((_, i) => i).sort((a, b) => {
    const [x, y] = [keys[a], keys[b]]
    if (x === null || y === null) return (x === null) - (y === null) || a - b
    const c = ranked ? ranked(x, y) : typeof x === 'string' ? x.localeCompare(y, undefined, { numeric: true, sensitivity: 'base' }) : x - y
    return sign * c || a - b
  })
}

// Whether a cell (`text`) passes its column's `filter`: select / multi-select { values: [...] } (one of them),
// number { min, max } (as typed), date { from, to } (days, ends included), checkbox 'done' | 'open'; text and links have none
export function cellPasses(type, text, filter) {
  if (filter === undefined || filter === null) return true
  const v = cellValue(type, text)
  switch (type) {
    case 'select': return !filter.values?.length || filter.values.includes(v)
    case 'multi': return !filter.values?.length || filter.values.some(x => v.includes(x))
    case 'number': {
      const [min, max] = [bound(filter.min), bound(filter.max)]
      if (min === null && max === null) return true
      return v !== null && (min === null || v >= min) && (max === null || v <= max)
    }
    case 'date': {
      if (!filter.from && !filter.to) return true
      const day = v && dateKey({ ...v, hour: 0, minute: 0 })
      return day !== null && (!filter.from || day >= dateKey({ ...filter.from, hour: 0, minute: 0 })) && (!filter.to || day <= dateKey({ ...filter.to, hour: 0, minute: 0 }))
    }
    case 'checkbox': return filter === 'done' ? v : filter === 'open' ? !v : true
    default: return true
  }
}

// A number filter's bound as typed ('' or anything not a number: none)
const bound = v => v == null || String(v).trim() === '' || isNaN(Number(v)) ? null : Number(v)

// Whether a filter filters anything
export const isFiltering = filter => filter != null && (typeof filter === 'string'
  || !!filter.values?.length || bound(filter.min) !== null || bound(filter.max) !== null || !!filter.from || !!filter.to)

// --- The table's markdown ---

// A table line's cells: [{ start, end }] (offsets in the line, the text between its pipes, spaces included). Only an
// escaped pipe (\|) doesn't split: as on GitHub, one inside `code` does too.
function lineCells(line) {
  const pipes = []
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '\\') i++
    else if (line[i] === '|') pipes.push(i)
  }
  const lead = line.trimStart().startsWith('|') ? pipes.shift() : -1
  const cells = []
  let from = lead + 1
  for (const p of pipes) { cells.push({ start: from, end: p }); from = p + 1 }
  if (line.slice(from).trim()) cells.push({ start: from, end: line.length })
  return { cells, closed: !line.slice(from).trim() && pipes.length > 0 }
}

// A table's markdown (`raw`: one block, the table alone) as its body rows: [{ start, end, cells: [{ start, end }] }]
// with offsets in `raw`; null when it isn't a plain table (one in a quote or a list)
export const tableRows = raw => tableLines(raw)?.slice(2) ?? null

// The same for every line of the table: the header row, its divider, then the body rows
function tableLines(raw) {
  const lines = []
  let at = 0
  for (const line of raw.split('\n')) { lines.push({ line: line.replace(/\r$/, ''), at }); at += line.length + 1 }
  const table = lines.filter(l => l.line.trim())
  if (table.length < 2 || !/^ {0,3}\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(table[1].line) || !table[0].line.includes('|')) return null
  return table.map(({ line, at }) => {
    const { cells, closed } = lineCells(line)
    return { start: at, end: at + line.length, closed, cells: cells.map(c => ({ start: at + c.start, end: at + c.end })) }
  })
}

// `order` (a table's body rows as shown, or its columns: indexes in the note's order) with `from` moved next to `to`,
// after it with `after`
export function movedInOrder(order, from, to, after) {
  if (from === to) return order
  const out = order.filter(r => r !== from)
  out.splice(out.indexOf(to) + (after ? 1 : 0), 0, from)
  return out
}

// `raw` with its body rows in `order` (order[i]: the row that goes at i), never above the header, keeping the line
// breaks between them
export function reorderTableRows(raw, order) {
  const rows = tableRows(raw)
  if (!rows || order.length !== rows.length) return raw
  const lines = rows.map(r => raw.slice(r.start, r.end))
  const breaks = rows.slice(0, -1).map((r, i) => raw.slice(r.end, rows[i + 1].start))
  return raw.slice(0, rows[0].start) + order.map((r, i) => lines[r] + (breaks[i] ?? '')).join('') + raw.slice(rows.at(-1).end)
}

// `raw` with its columns in `order` (order[i]: the column that goes at i), in every line, the divider's too (it holds the
// columns' alignment). Cells keep their spacing; a row too short gets the empty cells it needs before its last one, and a
// line without its outer pipes gets them (an empty cell at its start would be lost); cells past the header's stay last
export function reorderTableColumns(raw, order) {
  if (order.length !== tableLines(raw)?.[0].cells.length) return raw
  return withLines(raw, texts => {
    const moved = [...order.map(c => texts[c]), ...texts.slice(order.length)]
    while (moved.length > 1 && moved.at(-1) === undefined) moved.pop()
    return moved
  })
}

// `raw` with every line's cells written as `edit(texts, i)` gives them (`i`: 0 the header, 1 the divider; undefined: an empty cell)
function withLines(raw, edit) {
  let out = raw
  for (const [i, { start, end, cells, closed }] of [...tableLines(raw).entries()].reverse()) {
    const line = raw.slice(start, end)
    const indent = line.match(/^\s*/)[0]
    const framed = closed && line[indent.length] === '|'
    const texts = cells.map(c => raw.slice(c.start, c.end)).map(t => framed ? t : ` ${t.trim()} `)
    out = out.slice(0, start) + `${indent}|${edit(texts, i).map(t => t ?? '  ').join('|')}|` + out.slice(end)
  }
  return out
}

// `raw` (one table) with an empty row at the bottom, or an empty column on the right (in every line; cells past the header's,
// which don't show, stay past it); nothing changes when `raw` isn't a plain table
export function withNewRow(raw) {
  const lines = tableLines(raw)
  if (!lines) return raw
  const { end } = lines.at(-1)
  return raw.slice(0, end) + (raw.includes('\r\n') ? '\r\n' : '\n') + `|${'  |'.repeat(lines[0].cells.length)}` + raw.slice(end)
}
export function withNewColumn(raw) {
  const count = tableLines(raw)?.[0].cells.length
  if (!count) return raw
  return withLines(raw, (texts, i) => {
    const divider = texts[count - 1]?.startsWith(' ') ? ' --- ' : '---'
    return [...Array.from({ length: count }, (_, c) => texts[c]), i === 1 ? divider : undefined, ...texts.slice(count)]
  })
}

// `raw` (one table) without body row `row` (its line and the break after it, or before it for the last line); nothing
// changes when `raw` isn't a plain table or has no such row
export function withoutRow(raw, row) {
  const target = tableRows(raw)?.[row]
  if (!target) return raw
  const next = raw.indexOf('\n', target.end)
  if (next !== -1) return raw.slice(0, target.start) + raw.slice(next + 1)
  const prev = raw.lastIndexOf('\n', target.start - 1)
  return raw.slice(0, raw[prev - 1] === '\r' ? prev - 1 : prev) + raw.slice(target.end)
}

// The order that puts back what `order` reordered (reorderTableRows, reorderTableColumns): where each one went
export const undoneOrder = order => order.reduce((back, r, i) => { back[r] = i; return back }, [])

// A cell's text as written in its table (a line break as a space, `|` escaped unless it is already), and read back
export const escapeCell = text => text.replace(/\r?\n/g, ' ').replace(/\\.|\|/g, m => m === '|' ? '\\|' : m)
export const unescapeCell = text => text.replace(/\\(.)/g, (m, c) => c === '|' ? c : m)

// Where the cell in column `col` of body row `row` (HEAD: the header's) is in `raw` (one table): `start` and `end` of its text,
// and `before` and `after`, what stands around it once it's written. A row too short gets the cells it lacks there, and a
// first or last cell the outer pipe it lacks, so an emptied one is still a cell. Null when there's no such row
export const HEAD = -1
export function tableCell(raw, row, col) {
  const lines = tableLines(raw)
  const line = row === HEAD ? lines?.[0] : lines?.slice(2)[row]
  if (!line) return null
  const cell = line.cells[col]
  if (!cell) {
    const lacking = '  |'.repeat(col - line.cells.length)
    return { start: line.end, end: line.end, before: raw.slice(0, line.end) + (line.closed ? '' : ' |') + lacking + ' ', after: ' |' + raw.slice(line.end) }
  }
  const text = raw.slice(cell.start, cell.end)
  const start = cell.start + (text.trim() ? text.length - text.trimStart().length : 0)
  return {
    start, end: start + text.trim().length,
    before: raw.slice(0, cell.start) + (cell.start === line.start ? '| ' : ' '),
    after: (cell.end === line.end ? ' |' : ' ') + raw.slice(cell.end),
  }
}

// `raw` with cells written: `edits` [{ row, col, text }] (body rows)
export const withCells = (raw, edits) => edits.reduce((out, { row, col, text }) => {
  const cell = tableCell(out, row, col)
  return cell ? cell.before + escapeCell(text) + cell.after : out
}, raw)
