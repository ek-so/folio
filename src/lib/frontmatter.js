// A note's properties: the front matter block at its very top, as in Obsidian
// and Jekyll:
//   ---
//   status: In progress
//   tags: [work, urgent]
//   ---
// or the same block right under the "# heading" that opens the note (only blank lines between them), when every line of it
// reads as a property: there "---" is also a divider, so text between two of them stays text.
// Only flat `key: value` lines are read (a value can be a [list] or `- item`
// lines under its key); anything else in the block is kept as it is.

// The property shown as a note's description: plain text under its title, never a badge
export const DESCRIPTION = 'description'

const OPEN = /^---[ \t]*\r?\n/
const CLOSE = /^(?:---|\.\.\.)[ \t]*$/
const KEY = /^([^\s:#-][^:]*?):(?:[ \t]+(.*?))?[ \t]*$/
// A `- item` line of a list, indented or not (both are YAML; a key never starts with "-")
const ITEM = /^[ \t]*-[ \t]+(.*?)[ \t]*$/

// The "# heading" a note opens with and the blank lines around it, up to a "---" line
const TITLE_LEAD = /^(?:[ \t]*\r?\n)*( {0,3}#[ \t]+\S[^\n]*\n)(?:[ \t]*\r?\n)*(?=---[ \t]*\r?\n)/

const unquote = s => /^(["']).*\1$/.test(s) ? s.slice(1, -1) : s
const parseValue = s => {
  if (!s) return ''
  if (s.startsWith('[') && s.endsWith(']')) return s.slice(1, -1).split(',').map(x => unquote(x.trim())).filter(Boolean)
  return unquote(s)
}

// { props: [{ key, value }], end } for the note's front matter (`value`: a
// string, '' when empty, or a list of strings; `start`: where the block starts, 0 at the note's top, more under its
// heading; `open` and `close`: where its lines start and its closing line; `end`: where that ends), or null when the
// note has none. `typing`: under a heading too, lines that aren't properties are let through (one being typed)
export function frontMatter(text, typing = false) {
  const start = OPEN.test(text) ? 0 : text.match(TITLE_LEAD)?.[0].length
  if (start === undefined) return null
  const strict = start > 0 && !typing
  const props = []
  const open = start + text.slice(start).match(OPEN)[0].length
  let at = open
  while (at <= text.length) {
    const nl = text.indexOf('\n', at)
    const lineEnd = nl === -1 ? text.length : nl
    const line = text.slice(at, lineEnd).replace(/\r$/, '')
    if (CLOSE.test(line)) return start && !props.length ? null : { props, start, open, close: at, end: nl === -1 ? text.length : nl + 1 }
    const item = line.match(ITEM)
    const last = props.at(-1)
    if (item && last) last.value = [...(Array.isArray(last.value) ? last.value : last.value ? [last.value] : []), unquote(item[1])]
    else {
      const m = line.match(KEY)
      if (m) props.push({ key: m[1].trim(), value: parseValue(m[2]) })
      else if (strict && line.trim() && !(last && /^[ \t]/.test(line))) return null
    }
    if (nl === -1) break
    at = nl + 1
  }
  return null // never closed: not front matter
}

// The blank lines between the heading and the front matter `fm` under it ('' for one at the note's top)
export const gapBefore = (text, fm) => /\n((?:[ \t]*\r?\n)*)$/.exec(text.slice(0, fm.start))?.[1] ?? ''

// `text` without its front matter block (and `gapBefore` it)
export function withoutFrontMatter(text) {
  const fm = frontMatter(text)
  return fm ? text.slice(0, fm.start - gapBefore(text, fm).length) + text.slice(fm.end) : text
}

// `body` (withoutFrontMatter) with `block` (its "---" lines included) under the "# heading" it opens with, after `gap`;
// on top when it opens with anything else, so the properties stay properties
export function withBlockUnderTitle(body, block, gap = '') {
  const heading = /^(?:[ \t]*\r?\n)* {0,3}#[ \t]+\S[^\n]*(?:\n|$)/.exec(body)?.[0] ?? ''
  const after = body.slice(heading.length)
  return (heading && heading.replace(/\n?$/, '\n') + gap) + block + (after && !block.endsWith('\n') ? '\n' : '') + after
}

// Why `key` can't be a property name (one `withKeys` writes and `frontMatter` reads back), or null
export function keyNameError(key) {
  const m = /\n/.test(key) ? null : `${key}:`.match(KEY)
  return m && m[1].trim() === key ? null : 'A property name can\'t start with "-" or "#", or contain ":".'
}

// The note's properties as { key: value }
export const properties = text => Object.fromEntries((frontMatter(text)?.props ?? []).map(p => [p.key, p.value]))

// How many colors badges can have (--tag-0 … in index.css)
export const PROPERTY_COLORS = 20
// The first of them, the brightest and furthest apart: a value's automatic color and an emoji's tint are one of these.
// Its name hashes to one of them, so changing this number would recolor every value whose color wasn't picked.
export const MAIN_COLORS = 10

const hash = text => [...text].reduce((h, c) => (h * 131 + c.charCodeAt(0)) >>> 0, 7)

// The color (0 … PROPERTY_COLORS - 1) of each of `values` of the property `key`
// as a Map: the values of one property all differ (up to PROPERTY_COLORS of
// them; more start over). A value in `chosen` ({ value: color }, picked by the
// user: lib/tagColors.js) has its color; the others avoid the chosen ones. Each
// prefers the color its name hashes to, so it keeps it while the others stay
// the same; one that finds it taken (values taken in alphabetical order) gets
// the next free one: of the first MAIN_COLORS, then of the rest.
export function valueColors(key, values, chosen = {}) {
  const colors = new Map()
  const all = [...new Set(values)].sort((a, b) => a.localeCompare(b))
  for (const value of all) if (Number.isInteger(chosen[value])) colors.set(value, chosen[value])
  let used = new Set(colors.values())
  for (const value of all) {
    if (colors.has(value)) continue
    if (used.size === PROPERTY_COLORS) used = new Set()
    const first = hash(`${key}\n${value}`) % MAIN_COLORS
    let color = first
    for (let i = 1; used.has(color); i++) color = i < MAIN_COLORS ? (first + i) % MAIN_COLORS : i
    used.add(color)
    colors.set(value, color)
  }
  return colors
}

// A property's value as the strings to show (empty ones left out)
export const valueList = value => (Array.isArray(value) ? value : [value]).filter(v => v !== '' && v != null)

// `text` with the properties `keys` it has moved to the top of its front matter, in that order (each with its
// `- item` and indented lines, and the comment or blank lines just above it); the other lines keep their order below them.
// Text without front matter is returned as it is.
export function withKeysFirst(text, keys) {
  const fm = frontMatter(text)
  if (!fm) return text
  const start = fm.open
  const lines = text.slice(start, fm.close).split('\n')
  if (lines.at(-1) === '') lines.pop() // the line break before the closing line
  const blocks = [] // [{ key, lines }]: a key's line, with the comments above it and its items or indented lines below
  let above = [] // comment and blank lines waiting for the key under them
  for (const line of lines) {
    const m = line.match(KEY)
    if (m && !ITEM.test(line)) { blocks.push({ key: m[1].trim(), lines: [...above, line] }); above = [] }
    else if (blocks.length && (ITEM.test(line) || /^[ \t]+\S/.test(line))) { blocks.at(-1).lines.push(...above, line); above = [] }
    else above.push(line)
  }
  const first = keys.flatMap(k => blocks.filter(b => b.key === k))
  const rest = blocks.filter(b => !keys.includes(b.key))
  const body = [...first, ...rest].flatMap(b => b.lines).concat(above).join('\n') // lines after the last key stay last
  return text.slice(0, start) + body + (body ? '\n' : '') + text.slice(fm.close)
}

// `text` with every key of `keys` it doesn't have yet, empty, at the end of its
// front matter (a block is added on top when it has none). The rest is untouched.
export function withKeys(text, keys) {
  const fm = frontMatter(text)
  const have = new Set(fm?.props.map(p => p.key))
  const missing = [...new Set(keys)].filter(k => !have.has(k))
  if (!missing.length) return text
  const lines = missing.map(k => `${k}:\n`).join('')
  if (!fm) return `---\n${lines}---\n${text}`
  const before = text.slice(0, fm.close)
  return before + (before.endsWith('\n') ? '' : '\n') + lines + text.slice(fm.close)
}

// A date property's reminder is a property named after it with this after its name (lib/reminders.js)
export const REMINDER_SUFFIX = '-reminder'

// `text` without the properties `keys` (each line, with its `- item` lines), and the reminders named after them (a
// date's reminder goes with its date, never left behind unseen); a block left empty goes too. The rest is untouched.
export function withoutKeys(text, given) {
  const keys = [...given, ...given.map(k => k + REMINDER_SUFFIX)]
  const fm = frontMatter(text)
  if (!fm || !fm.props.some(p => keys.includes(p.key))) return text
  const { open } = fm
  const lines = text.slice(open, fm.close).split(/(?<=\n)/)
  const kept = []
  let dropping = false
  for (const line of lines) {
    const bare = line.replace(/\r?\n$/, '')
    if (dropping && (ITEM.test(bare) || /^[ \t]+\S/.test(bare))) continue
    const m = bare.match(KEY)
    dropping = !!m && keys.includes(m[1].trim())
    if (!dropping) kept.push(line)
  }
  if (!kept.some(l => l.trim())) return withoutFrontMatter(text)
  return text.slice(0, open) + kept.join('') + text.slice(fm.close)
}

const quoted = s => /^[["'#]/.test(s) ? `"${s}"` : s

// `text` with the property `key` set to `value` (a string, or a list of strings
// for a property that has a list: `[a, b]` stays inline, `- item` lines stay
// lines, and a value with "," or brackets goes on lines), added when the note
// lacks it. Empty strings are dropped; no value leaves `key:`. The rest is untouched.
export function withValue(text, key, value) {
  if (value === null) return withoutKeys(text, [key]) // null: the property taken out (a date's reminder set to None)
  const base = withKeys(text, [key])
  const fm = frontMatter(base)
  const { open } = fm
  const lines = base.slice(open, fm.close).split(/(?<=\n)/)
  const bare = l => l.replace(/\r?\n$/, '')
  const at = lines.findIndex(l => bare(l).match(KEY)?.[1].trim() === key)
  let end = at + 1
  while (end < lines.length && (ITEM.test(bare(lines[end])) || /^[ \t]+\S/.test(bare(lines[end])))) end++
  const eol = lines[at].match(/\r?\n$/)?.[0] ?? '\n'
  const wasItems = lines.slice(at + 1, end).some(l => ITEM.test(bare(l)))
  const indent = lines.slice(at + 1, end).map(l => bare(l).match(/^([ \t]*)-[ \t]/)?.[1]).find(i => i !== undefined) ?? '  ' // its items' own
  let out
  if (Array.isArray(value)) {
    const items = value.map(v => v.trim()).filter(Boolean)
    if (!items.length) out = `${key}:${eol}`
    else if (!wasItems && items.every(i => !/[,[\]]/.test(i))) out = `${key}: [${items.map(quoted).join(', ')}]${eol}`
    else out = `${key}:${eol}` + items.map(i => `${indent}- ${quoted(i)}${eol}`).join('')
  } else {
    const v = value.trim()
    out = `${key}:${v ? ' ' + quoted(v) : ''}${eol}`
  }
  lines.splice(at, end - at, out)
  return base.slice(0, open) + lines.join('') + base.slice(fm.close)
}

// `text` with `value` taken out of the property `key`: empty when it was the
// property's value, gone from the list when it was one of them; else as it is
export function withoutValue(text, key, value) {
  const have = properties(text)[key]
  if (Array.isArray(have)) return have.includes(value) ? withValue(text, key, have.filter(v => v !== value)) : text
  return have === value ? withValue(text, key, '') : text
}

// `text` with `from` renamed `to` in the property `key` (in its list, once, when
// the note already has `to`), or as it is when it doesn't have `from`
export function renameValue(text, key, from, to) {
  if (from === to) return text
  const have = properties(text)[key]
  if (Array.isArray(have)) return have.includes(from) ? withValue(text, key, [...new Set(have.map(v => v === from ? to : v))]) : text
  return have === from ? withValue(text, key, to) : text
}

// `text` with `title` as its title property; an empty one takes the property out (the heading or file name shows again)
export const withTitle = (text, title) => title.trim() ? withValue(text, 'title', title) : withoutKeys(text, ['title'])

// `text` with its title changed to `title`, where the title comes from (noteTitle): its `title` property if it has one,
// else its first "# heading" (the text after the # is replaced, nothing else), else a `title` property
export function withNoteTitle(text, title) {
  const clean = title.trim()
  const fm = frontMatter(text)
  if (fm?.props.some(p => p.key === 'title' && typeof p.value === 'string' && p.value.trim())) return withTitle(text, clean)
  const heading = titleHeading(text)
  if (!heading || !clean) return withTitle(text, clean)
  return text.slice(0, heading.start) + heading.lead + clean + heading.trail + text.slice(heading.end)
}

// What a property's values can do in a set of notes (`texts`: the scope, a folder or a board), the
// same for the note preview and the board: `options(key)` the values to choose from, `count(key,
// value)` how many notes have it, `removeValue` and `editValue` (rename and recolor) edits through
// `editAll(edit, first)`, which applies `edit(text)` to every note of the scope after the change
// `first` (ch => ch), in one step. `setColor(key, value, color)`: the color change (useTagColors).
// `cache`: where `options` keeps each property's values (every badge asks for them), kept by the
// caller while `texts` stay the same.
export function valueActions(texts, editAll, setColor, cache = new Map()) {
  return {
    options: key => {
      if (!cache.has(key)) cache.set(key, valuesOf(texts, key))
      return cache.get(key)
    },
    count: (key, value) => countValue(texts, key, value),
    removeValue: (key, value, first) => editAll(t => withoutValue(t, key, value), first),
    editValue: (key, from, to, color, first) => {
      const recolor = setColor(key, to, color)
      return editAll(t => renameValue(t, key, from, to), first ? ch => recolor(first(ch)) : recolor)
    },
  }
}

// How many of `texts` (notes) have `value` as the property `key`
export const countValue = (texts, key, value) => texts.filter(t => valueList(properties(t)[key] ?? '').includes(value)).length

// The values the property `key` has in `texts` (notes), each once, sorted
export function valuesOf(texts, key) {
  const seen = new Set()
  for (const text of texts) {
    const value = properties(text)[key]
    if (value !== undefined) valueList(value).forEach(v => seen.add(v))
  }
  return [...seen].sort((a, b) => a.localeCompare(b))
}

// `text` with the property `from` named `to` (its value kept), or as it is
// when it has no `from`
export function renameKey(text, from, to) {
  const fm = frontMatter(text)
  if (!fm?.props.some(p => p.key === from)) return text
  const { open } = fm
  const block = text.slice(open, fm.close).split(/(?<=\n)/).map(line => {
    const m = line.replace(/\r?\n$/, '').match(KEY)
    return m && m[1].trim() === from ? line.replace(m[1], to) : line
  })
  return text.slice(0, open) + block.join('') + text.slice(fm.close)
}

// `text` with its front matter turned into blank lines of the same length, so
// the preview skips it while every offset still matches the note
export function blankFrontMatter(text) {
  const fm = frontMatter(text)
  return fm ? text.slice(0, fm.start) + text.slice(fm.start, fm.end).replace(/[^\n]/g, ' ') + text.slice(fm.end) : text
}

// A copy's text: its title (the `title` property, else its first "# heading") with " (copy)" after
// it, so the two tell apart; a note with neither is left as it is (its file name differs)
export function copyTitled(text) {
  const fm = frontMatter(text)
  const title = fm?.props.find(p => p.key === 'title')?.value
  if (typeof title === 'string' && title.trim()) return withValue(text, 'title', `${title.trim()} (copy)`)
  const heading = titleHeading(text)
  return heading ? text.slice(0, heading.start) + heading.lead + heading.title + ' (copy)' + heading.trail + text.slice(heading.end) : text
}

// A note's title: its `title` property, else its first "# heading" (outside
// the front matter), else `fallback` (its file name)
export function noteTitle(text, fallback) {
  const fm = frontMatter(text)
  const title = fm?.props.find(p => p.key === 'title')?.value
  if (typeof title === 'string' && title.trim()) return title.trim()
  return titleHeading(text)?.title ?? fallback
}

// The first "# heading" outside the front matter and fenced code (a "# comment" in a code block is no title):
// { title, lead: the "# " before it, trail: what's after it, start, end: its line's offsets }, or null
function titleHeading(text) {
  const fm = frontMatter(text)
  let at = fm && !fm.start ? fm.end : 0 // properties under a heading: it's that one
  let fence = null // the open code fence's marker (``` or ~~~, or longer)
  for (const raw of text.slice(at).split('\n')) {
    const line = raw.replace(/\r$/, '')
    const marker = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1]
    if (fence) {
      if (marker && marker[0] === fence[0] && marker.length >= fence.length && !line.trim().slice(marker.length).trim()) fence = null
    } else if (marker) fence = marker
    else {
      const heading = /^( {0,3}#[ \t]+)(.+?)([ \t#]*)$/.exec(line)
      if (heading) return { title: heading[2], lead: heading[1], trail: heading[3], start: at, end: at + line.length }
    }
    at += raw.length + 1
  }
  return null
}

// Where the "# heading" the note's title comes from is, for a preview that shows the title above it already (a Note
// widget's card): { start, end } of its line, or null when its title is a `title` property or it has none
export function titleHeadingSpan(text) {
  const title = frontMatter(text)?.props.find(p => p.key === 'title')?.value
  const heading = !(typeof title === 'string' && title.trim()) && titleHeading(text)
  return heading ? { start: heading.start, end: heading.end } : null
}


export function propertyRenameError(texts, from, to) {
  if (from === to) return null
  const invalid = keyNameError(to) ?? (to === DESCRIPTION ? 'The description is always shown.' : null)
  if (invalid) return invalid
  return texts.some(text => {
    const keys = frontMatter(text)?.props ?? []
    return keys.some(p => p.key === from) && keys.some(p => p.key === to)
  }) ? `Some notes already have “${to}”.` : null
}
