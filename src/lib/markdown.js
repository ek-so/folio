import { marked } from 'marked'
import { blankFrontMatter, frontMatter, gapBefore, withBlockUnderTitle, withoutFrontMatter, withValue } from './frontmatter.js'
import { fileName } from './files.js'
import { findDates, formatDate, dateLabel, isoDate } from './dates.js'

marked.setOptions({ breaks: true, gfm: true })

// Phones' smart punctuation turns "---" into "—-" (and "--" into "—").
// Treat a line of em dashes and hyphens worth 3+ hyphens as a divider.
const DASH_LINE = /^ {0,3}([—-]*—[—-]*)[ \t]*(?:\n+|$)/
marked.use({ extensions: [{
  name: 'dashDivider',
  level: 'block',
  start: src => src.match(/^ {0,3}[—-]*—[—-]*[ \t]*$/m)?.index,
  tokenizer(src) {
    const m = src.match(DASH_LINE)
    if (!m || [...m[1]].reduce((n, c) => n + (c === '—' ? 2 : 1), 0) < 3) return
    return { type: 'hr', raw: m[0] }
  },
}] })

// "text" followed by "---" is a divider, not a setext h2 heading ("===" still
// makes an h1). Done in the lexer, so block offsets keep matching the note.
const SETEXT = /^((?:[^\n]+\n)+?) {0,3}(=+|-+)[ \t]*(?:\n|$)/
marked.use({ tokenizer: {
  lheading(src) {
    const m = src.match(SETEXT)
    if (m?.[2][0] !== '-') return false
    // The lines above stay one paragraph; the "---" is lexed next, as <hr>
    const text = m[1].replace(/\n$/, '')
    return { type: 'paragraph', raw: m[1], text, tokens: this.lexer.inline(text) }
  },
} })

// GitHub alerts: "> [!NOTE]" (TIP, IMPORTANT, WARNING, CAUTION) on its own
// line becomes a colored callout, titled "Note", "Tip"…
const ALERT = /^\[!(note|tip|important|warning|caution)\][ \t]*(?:\n|$)/i
marked.use({ useNewRenderer: true, renderer: {
  blockquote({ text }) {
    const m = text.match(ALERT)
    if (!m) return false
    const body = this.parser.parse(marked.lexer(text.slice(m[0].length)))
    const type = m[1].toLowerCase()
    const title = type[0].toUpperCase() + type.slice(1)
    return `<blockquote class="callout callout-${type}">\n<p class="callout-title">${title}</p>\n${body}</blockquote>\n`
  },
} })

// Markdown inside HTML reads as everywhere else: in an HTML block, the text between its tags becomes the block's
// `tokens`, its tags staying raw HTML. Text starting on a line of its own reads as blocks (a list, a heading, a
// paragraph); text right after a tag as one line: a heading when it starts with #…, else its inline markdown (bold,
// links, dates). So <summary>### Title</summary> is a heading title. Code, preformatted text, scripts, styles and
// comments stay as written.
const TAG = /<\/?[a-zA-Z][^>]*>/g
const RAW_HTML = /<(pre|code|script|style|textarea)[\s>]|<!--/i
const HEADING = /^(#{1,6})[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/
marked.use({ tokenizer: {
  html(src) {
    const token = marked.Tokenizer.prototype.html.call(this, src)
    if (!token || RAW_HTML.test(token.raw)) return token
    const parts = []
    const tag = raw => parts.push({ type: 'html', block: false, pre: false, raw, text: raw })
    const text = raw => {
      const body = raw.trim()
      if (!body) return tag(raw) // the line breaks and spaces between tags, as written
      const lines = /^\s*\n/.test(raw) // starting on a line of its own
      const heading = !lines && body.match(HEADING)
      if (heading) parts.push({ type: 'heading', raw, depth: heading[1].length, text: heading[2], tokens: this.lexer.inline(heading[2]) })
      else if (lines) parts.push({ type: 'html', block: false, pre: false, raw, text: '', tokens: this.lexer.blockTokens(body, []) })
      else parts.push({ type: 'text', raw, text: body, tokens: this.lexer.inline(body) })
    }
    let last = 0
    for (const m of token.raw.matchAll(TAG)) {
      if (m.index > last) text(token.raw.slice(last, m.index))
      tag(m[0])
      last = m.index + m[0].length
    }
    if (last < token.raw.length) text(token.raw.slice(last))
    if (parts.some(p => p.type !== 'html' || p.tokens)) token.tokens = parts
    return token
  },
} })
marked.use({ useNewRenderer: true, renderer: {
  html(token) { return token.tokens ? this.parser.parse(token.tokens, false) : token.text },
} })

// Blank lines written between two list items show as a gap there (`gap-after`, App.css), and only there, as tall as how
// many there are (`--gap-lines`: the first a paragraph's gap, each more a line): the rest of the list keeps its items
// close, however loose the list is
marked.use({ useNewRenderer: true, renderer: {
  listitem(item) {
    const html = marked.Renderer.prototype.listitem.call(this, item)
    const blank = /\n((?:[ \t]*\n)+)\s*$/.exec(item.raw)?.[1].split('\n').length - 1
    return blank ? html.replace(/^<li/, `<li class="gap-after" style="--gap-lines: ${Math.min(blank, 20)}"`) : html
  },
} })

// Dates in the text (lib/dates.js; not in code or links) become date spots: an empty
// <time> the preview fills with a DateBadge, its label in `data-label`, what's typed in `data-raw`.
function splitDates(token) {
  const parts = []
  let last = 0
  const piece = text => ({ type: 'text', raw: text, text, escaped: token.escaped })
  for (const { start, end, date } of findDates(token.text)) {
    if (start > last) parts.push(piece(token.text.slice(last, start)))
    parts.push({ type: 'date', raw: token.text.slice(start, end), date })
    last = end
  }
  if (!parts.length) return [token]
  if (last < token.text.length) parts.push(piece(token.text.slice(last)))
  return parts
}

// Inline tokens with their text's dates turned into date tokens; links and code are left alone
const withDates = tokens => tokens.flatMap(t =>
  t.type === 'text' && !t.tokens ? splitDates(t)
    : t.tokens && t.type !== 'link' ? [{ ...t, tokens: withDates(t.tokens) }]
      : [t])

marked.use({
  extensions: [{
    name: 'date',
    renderer: ({ raw, date }) => `<time class="date-spot" datetime="${isoDate(date)}" data-label="${dateLabel(date)}" data-raw="${escapeAttr(raw)}"></time>`,
  }],
})

// Tags: a note's tasks or items can open with a ==tag== (from their ⋯: Flag as ▸); Important's items the board card shows under its description. It is written in the item,
// first in its text (after the list marker and the checkbox), so it stays with the item and the note carries its meaning
const TAG_START = /^==[^=\n]+?==[ \t]*/
const ITEM_LEAD = String.raw`[ \t]*(?:[-*+]|\d{1,9}[.)])[ \t]+(?:\[[ xX]\][ \t]+)?`
const FLAGGED_LINE = new RegExp(`^(${ITEM_LEAD})==Important==[ \\t]*`)
const TAG_LINE = new RegExp(`^(${ITEM_LEAD})==([^=\\n]+?)==[ \\t]*`)

const escapeAttr = s => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

// Where the preview shows plain text (where it shows dates as badges): [start, end] of each piece of `markdown`'s
// text, not in the front matter, code, links, images or HTML tags
function textRanges(markdown) {
  const ranges = []
  const KEEP = new Set(['code', 'codespan', 'html', 'link', 'image', 'def'])
  // `tokens` found in order in `src` (at `base` in the markdown) from `offset`; returns where it stopped
  const walk = (tokens, src, base, offset = 0) => {
    for (const t of tokens ?? []) {
      const at = src.indexOf(t.raw, offset)
      if (at === -1) continue
      offset = at + t.raw.length
      if (KEEP.has(t.type) && !(t.type === 'html' && t.tokens)) continue // HTML's text between its tags is text
      if (t.type === 'text' && !t.tokens) ranges.push([base + at, base + offset])
      else if (t.type === 'table') [...t.header, ...t.rows.flat()].reduce((o, cell) => walk(cell.tokens, t.raw, base + at, o), 0)
      else walk(t.items ?? t.tokens, t.raw, base + at)
    }
    return offset
  }
  const text = blankFrontMatter(markdown) // same length, positions stay
  walk(marked.lexer(text), text, 0)
  return ranges
}

// The markdown with every date written as "17 Oct 2026, 14:30", in its text and in its properties'
// values. Anything that isn't text in the preview (code, links, HTML) or in a value stays as it is
export function withFixedDates(markdown, now = new Date()) {
  return withFixedValues(withFixedText(markdown, now), now)
}

// The properties' values with their dates written in one form, as text (`withValue`: a list item
// that gets a "," moves its list onto `- item` lines, so it stays one value)
function withFixedValues(markdown, now) {
  let text = markdown
  for (const { key, value } of frontMatter(markdown)?.props ?? []) {
    const fix = v => v ? withFixedText(v, now) : v
    const next = Array.isArray(value) ? value.map(fix) : fix(value)
    if ([next].flat().some((v, i) => v !== [value].flat()[i])) text = withValue(text, key, next)
  }
  return text
}

// The text's (not the front matter's) dates written in one form, where the preview shows them
function withFixedText(markdown, now) {
  let out = ''
  let last = 0
  for (const { start, end, date } of dateSpans(markdown, now)) {
    out += markdown.slice(last, start) + formatDate(date)
    last = end
  }
  return out + markdown.slice(last)
}

// The dates in `markdown`'s text where the preview shows them as badges, in order: [{ start, end, date }]
export const dateSpans = (markdown, now = new Date()) => textRanges(markdown).flatMap(([from, to]) =>
  findDates(markdown.slice(from, to), now).map(d => ({ ...d, start: from + d.start, end: from + d.end })))

// `text` with the date at `span` (from dateSpans) written as `date` ({ year, month, day, hour?, minute? })
export const withDate = (text, span, date) => text.slice(0, span.start) + formatDate(date) + text.slice(span.end)

// A property's value as one date ({ year, month, day, hour?, minute? }) when that's all it is, else null
export function valueDate(value, now = new Date()) {
  const text = typeof value === 'string' ? value.trim() : ''
  const [found] = findDates(text, now)
  return found && found.start === 0 && found.end === text.length ? found.date : null
}

// One line of markdown as HTML (a property's value, such as a description), its dates as date spots
export const renderInline = text => marked.Parser.parseInline(withDates(marked.Lexer.lexInline(text)))

// A ==tag== anywhere in the text (and the spaces after it) is a token of its own: an empty <span class="tag-spot"> the
// preview fills with a tag (red for Important, green for any other)
marked.use({ extensions: [{
  name: 'tag', level: 'inline',
  start: src => src.indexOf('=='),
  tokenizer(src) {
    const m = /^==([^=\n]+?)==[ \t]*/.exec(src)
    return m ? { type: 'tag', raw: m[0], text: m[1] } : undefined
  },
  renderer: token => `<span class="tag-spot" data-tag="${escapeAttr(token.text)}"></span>`,
}] })

// Run on the lexed tokens (renderBlocks lexes and parses separately, so marked's own walkTokens doesn't run)
const addDates = token => {
  if (token.type === 'table') for (const cell of [...token.header, ...token.rows.flat()]) cell.tokens = withDates(cell.tokens)
  else if (token.tokens && ['paragraph', 'heading', 'text'].includes(token.type)) token.tokens = withDates(token.tokens)
}

// Annotate rendered accordions with the source of their opening and closing tags,
// including nested accordions. Only HTML tokens can contribute tags.
function sourceAccordions(html, parts, starts, sourceOffset) {
  const stack = []
  const ranges = []
  for (const [i, token] of parts.entries()) {
    if (token.type !== 'html') continue
    for (const match of token.raw.matchAll(TAG)) {
      if (/^<details[\s>]/i.test(match[0])) {
        const range = { start: starts[i] + match.index }
        ranges.push(range)
        stack.push(range)
      } else if (/^<\/details\s*>$/i.test(match[0]) && stack.length) {
        stack.pop().end = starts[i] + match.index + match[0].length
      }
    }
  }
  if (!ranges.length) return html
  const opening = /<details(?=[\s>])/gi
  if ([...html.matchAll(opening)].length !== ranges.length) return html
  let i = 0
  return html.replace(opening, tag => {
    const { start, end } = ranges[i++]
    return end === undefined ? tag : `${tag} data-accordion-start="${sourceOffset(start)}" data-accordion-end="${sourceOffset(end)}"`
  })
}

// How many <details> a raw HTML token opens, minus how many it closes
const detailsDepth = raw => (raw.match(/<details[\s>]/gi) || []).length - (raw.match(/<\/details>/gi) || []).length

// HTML (unsanitized) where each top-level block is wrapped in
// <div data-src="start" data-len="length"> pointing at its markdown source.
// A <details> accordion (as on GitHub: <summary>, then markdown after a blank
// line, then </details>) is one block from its opening to its closing tag, so
// the browser doesn't close it early. The front matter (properties) isn't
// rendered: the preview shows it as badges. `hidden`: { start, end } of a line left out (a title heading the card
// shows above it, `titleHeadingSpan`): it doesn't count among the blank lines after a block.
export function renderBlocks(source, hidden = null) {
  const noProps = blankFrontMatter(source)
  const original = hidden ? noProps.slice(0, hidden.start) + ' '.repeat(hidden.end - hidden.start) + noProps.slice(hidden.end) : noProps
  // Marked normalizes line endings. Recover source offsets for CRLF files.
  const breaks = [...original.matchAll(/\r\n/g)].map((match, i) => match.index - i)
  const sourceOffset = offset => {
    const next = breaks.findIndex(at => at >= offset)
    return offset + (next === -1 ? breaks.length : next)
  }
  const markdown = original.replace(/\r\n?/g, '\n')
  const tokens = marked.lexer(markdown)
  marked.walkTokens(tokens, addDates)
  let offset = 0
  const emitted = [] // { start, end, part }
  let group = null // { start, end, tokens, depth } while inside <details>
  const emit = (start, end, parts, starts = [start]) => {
    const html = sourceAccordions(marked.parser(Object.assign(parts, { links: tokens.links })), parts, starts, sourceOffset)
    // A table sits in a scroll box (App.css `.table-scroll`): the table is at least as wide as the page, a wider one scrolls in it
    const part = html && parts.length === 1 && parts[0].type === 'table' ? `<div class="table-scroll">${html}</div>` : html
    if (part) emitted.push({ start: sourceOffset(start), end: sourceOffset(end), part })
  }
  for (const token of tokens) {
    const found = markdown.indexOf(token.raw, offset)
    const start = found === -1 ? offset : found
    offset = start + token.raw.length
    const depth = token.type === 'html' ? detailsDepth(token.raw) : 0
    if (group) {
      group.tokens.push(token)
      group.starts.push(start)
      group.end = offset
      group.depth += depth
      if (group.depth <= 0) { emit(group.start, group.end, group.tokens, group.starts); group = null }
      continue
    }
    if (depth > 0) { group = { start, end: offset, tokens: [token], starts: [start], depth }; continue }
    if (token.type === 'space') continue
    emit(start, offset, [token])
  }
  if (group) emit(group.start, group.end, group.tokens, group.starts) // never closed: still one block
  const fm = frontMatter(source)
  // More than one blank line written after a block shows as more room under it (`--gap-lines`, App.css)
  return emitted.map(({ start, end, part }, i) => {
    const next = emitted[i + 1]
    let between = next ? original.slice(start, next.start).replace(/\r\n?/g, '\n') : ''
    // A line left out (`hidden`: { start, end }, a title heading blanked out) isn't a blank line of the note's
    // (with the blank line that set it apart: the lines around it read as one gap)
    if (hidden && hidden.start >= start && hidden.end <= next?.start) {
      const before = between.slice(0, hidden.start - start)
      const after = between.slice(hidden.end - start + 1)
      between = before + (/\n[ \t]*\n$/.test(before) ? after.replace(/^[ \t]*\n/, '') : after)
    }
    // Nor are the properties under the note's heading
    const blank = next && !(fm?.start >= end && fm.end <= next.start) ? blankLines(between) : 0
    return `<div data-src="${start}" data-len="${end - start}"${blank > 1 ? ` style="--gap-lines: ${Math.min(blank, 20)}"` : ''}>${part}</div>`
  }).join('')
}

// How many blank lines end `text` (a block's markdown and what follows it, up to the next block)
const blankLines = text => (/\n((?:[ \t]*\n)+)[ \t]*$/.exec(text)?.[1].split('\n').length ?? 1) - 1

// Spaces as written: in rendered text a run of two or more spaces, or spaces opening a line (after a line break), would
// collapse into one or none; they become non-breaking spaces, so chords over lyrics and indents stay where they were
// typed. A run's last space stays a plain one, so a long line can still wrap there (a line's opening spaces, before any
// text, all become non-breaking). `lineStart`: the text starts a line. MarkdownPreview turns them back into spaces when
// copied
export function keptSpaces(text, lineStart) {
  const kept = text.replace(/ {2,}/g, run => '\u00a0'.repeat(run.length - 1) + ' ')
  return lineStart ? kept.replace(/^[ \u00a0]+/, run => '\u00a0'.repeat(run.length)) : kept
}

// A note's body (the front matter left out) as its top-level blocks' markdown, each without the line breaks after it
export function blocksOf(text) {
  return marked.lexer(withoutFrontMatter(text)).filter(t => t.type !== 'space').map(t => t.raw.replace(/\n+$/, ''))
}

// Every markdown link in `source` (not images), in the order the preview shows them:
// [{ start, end, label, href, bare }]. `label`: the link text's markdown; `bare`: a URL
// written as is (https://… or <https://…>), not [label](url)
export function linkSpans(source) {
  const markdown = blankFrontMatter(source)
  const tokens = marked.lexer(markdown)
  const spans = []
  let offset = 0
  for (const token of tokens) {
    const start = markdown.indexOf(token.raw, offset)
    if (start === -1) continue
    offset = start + token.raw.length
    let at = start
    marked.walkTokens([token], t => {
      if (t.type !== 'link') return
      const found = markdown.indexOf(t.raw, at)
      if (found === -1 || found >= offset) return
      at = found + t.raw.length
      spans.push({ start: found, end: at, label: t.text, href: t.href, bare: !t.raw.startsWith('[') })
    })
  }
  return spans
}

// An image's width, as Obsidian writes it, after its alt text: ![alt|300](a.png), or |300x200 (the height is
// ignored). Other viewers show it as part of the alt text, which only appears when the image can't load.
// `alt`: the alt text as written; gives { alt, width } (`width` null when it has none)
export function splitImageAlt(alt) {
  const m = alt.match(/^(.*?)\s*\|\s*(\d+)(?:x\d+)?\s*$/)
  return m && Number(m[2]) > 0 ? { alt: m[1], width: Number(m[2]) } : { alt, width: null }
}

// Every markdown image in `source`, in the order the preview shows them: [{ start, end, altStart, altEnd }]
// (offsets into `source`; the alt text is between altStart and altEnd)
export function imageSpans(source) {
  const markdown = blankFrontMatter(source)
  const tokens = marked.lexer(markdown)
  const spans = []
  let offset = 0
  for (const token of tokens) {
    const start = markdown.indexOf(token.raw, offset)
    if (start === -1) continue
    offset = start + token.raw.length
    let at = start
    marked.walkTokens([token], t => {
      if (t.type !== 'image') return
      const found = markdown.indexOf(t.raw, at)
      if (found === -1 || found >= offset) return
      at = found + t.raw.length
      const altEnd = t.raw.indexOf('](')
      if (altEnd < 2) return
      spans.push({ start: found, end: at, altStart: found + 2, altEnd: found + altEnd })
    })
  }
  return spans
}

// `text` with the image at `span` given `width` (px; null: no width, the image as it comes)
export function withImageWidth(text, span, width) {
  const { alt } = splitImageAlt(text.slice(span.altStart, span.altEnd))
  return text.slice(0, span.altStart) + (width ? `${alt}|${width}` : alt) + text.slice(span.altEnd)
}

// The markdown for a link named `name` to `url`; a bare URL stays bare while it has no other name
export function linkMarkdown(name, url, bare) {
  const u = url.trim()
  const n = name.trim()
  const dest = /[\s()<>]/.test(u) ? `<${u.replace(/[<>]/g, encodeURIComponent)}>` : u
  if (bare && dest === u && (!n || n === u)) return u
  return `[${n || u}](${dest})`
}

// A file's name as a link's text: its brackets escaped, so they don't end it
export const linkText = name => name.replace(/[[\]]/g, '\\$&')

// A markdown link to `path` in the repo, from its root ("/notes/a.md"), so it works pasted in any note
// (and follows renames like any link), named after it
export const repoLink = path => linkMarkdown(linkText(fileName(path)), '/' + path.replace(/[%?#]/g, encodeURIComponent))

// `text` with the link at `span` replaced by `markdown`; '' takes the link out with
// one of the spaces around it
export function replaceLink(text, span, markdown) {
  let { start, end } = span
  if (!markdown && text[end] === ' ' && (start === 0 || /[ \n]/.test(text[start - 1]))) end++
  else if (!markdown && text[start - 1] === ' ' && /^[ \n]?$/.test(text[end] ?? '')) start--
  return text.slice(0, start) + markdown + text.slice(end)
}

// The first word (letters and digits) of a piece of text, rendered or markdown alike ("**Fix** it" and
// "Fix it" both give "Fix"): to check that rendered list items are the ones found in the markdown
export const firstWord = text => text.match(/[\p{L}\p{N}]+/u)?.[0] ?? ''

// What Enter does at `cursor` in `text` on a list line, as GitHub does: a replacement `{ from, to, insert }` (put the
// cursor after `insert`), or null when it's a plain Enter. After a list item's marker, the new line starts the next
// one: same indent and marker, the next number in a numbered list, an empty `[ ]` after a task. Enter on an empty item
// removes its marker (ends the list).
const LIST_LINE = /^([ \t]*)(?:([-*+])|(\d{1,9})([.)]))([ \t]+)(\[[ xX]\](?:[ \t]+|$))?/
export function continueList(text, cursor) {
  const from = text.lastIndexOf('\n', cursor - 1) + 1
  const lineEnd = text.indexOf('\n', cursor)
  const line = text.slice(from, lineEnd < 0 ? text.length : lineEnd)
  const m = LIST_LINE.exec(line)
  if (!m || cursor - from < m[0].length) return null
  const [marker, indent, bullet, num, delimiter, gap, box] = m
  if (!line.slice(marker.length).trim()) return { from, to: from + line.length, insert: '' }
  const next = bullet ?? `${Number(num) + 1}${delimiter}`
  return { from: cursor, to: cursor, insert: `\n${indent}${next}${gap}${box ? '[ ] ' : ''}` }
}

// The lists in a list block's markdown `raw`, nested ones too, in the order the preview
// renders them: [{ ordered, first, items: [{ start, end, word }] }] (`word`: its text's first, `firstWord`). An item runs from its marker
// line to the next marker that isn't nested in it (its sub-lists and blank lines are in it).
// A change of marker (- to *, 1. to 1)) starts another list, as in markdown.
const LIST_MARKER = /^([ \t]*)([-*+]|(\d{1,9})([.)]))(?:[ \t]+|$)/
export function listsIn(raw) {
  const lists = []
  const marks = [] // every item, in order: { item, content }
  const stack = [] // open lists: { list, indent, content, kind }
  let at = 0
  for (const line of raw.split('\n')) {
    const m = line.match(LIST_MARKER)
    if (m) {
      const indent = m[1].replace(/\t/g, '    ').length
      const kind = m[3] ? m[4] : m[2]
      while (stack.length && indent < stack.at(-1).indent) stack.pop()
      let top = stack.at(-1)
      if (top && indent < top.content && top.kind !== kind) { stack.pop(); top = null } // same level, another list
      if (!top || indent >= top.content) {
        const list = { ordered: Boolean(m[3]), first: m[3] ? Number(m[3]) : 1, items: [] }
        lists.push(list)
        top = { list, indent, kind }
        stack.push(top)
      }
      top.content = indent + Math.max(m[0].length - m[1].length, m[2].length + 1) // where its text starts
      const item = { start: at, end: raw.length, word: firstWord(line.slice(m[0].length).replace(/^\[[ xX]\][ \t]*/, '').replace(TAG_START, '')) }
      top.list.items.push(item)
      for (const prev of marks) if (prev.item.end === raw.length && prev.item !== item && indent < prev.content) prev.item.end = at
      marks.push({ item, content: top.content })
    }
    at += line.length + 1
  }
  return lists
}

// The top-level blocks of a note's `source`, in order: [{ type (marked's), start, end, lists }] (offsets into `source`;
// `lists`: a list's, as listsIn gives them, with offsets into `source` too)
export function noteBlocks(source) {
  const markdown = blankFrontMatter(source)
  const blocks = []
  let offset = 0
  for (const token of marked.lexer(markdown)) {
    const start = markdown.indexOf(token.raw, offset)
    if (start === -1) continue
    offset = start + token.raw.length
    if (token.type === 'space' || token.type === 'def') continue
    const lists = token.type === 'list'
      ? listsIn(token.raw).map(l => ({ ...l, items: l.items.map(i => ({ ...i, start: i.start + start, end: i.end + start })) }))
      : []
    blocks.push({ type: token.type, start, end: offset, lists })
  }
  return blocks
}

// Where an item's text ends: before the line breaks that end it
const itemTextEnd = (text, i) => i.start + text.slice(i.start, i.end).replace(/\n+$/, '').length

// `text` with the item `from` ([list, item]; lists from listsIn, offsets into `text`) moved before the
// item `to` ([list, item]), or after it (`after`), into any list, its sub-items with it. It takes the
// target list's marker and indent, the gaps between items follow the target's, and the ordered lists it
// touches are numbered again from their first number. Unchanged when it would stay where it is.
export function moveListItem(text, lists, from, to, after = false) {
  const source = lists[from[0]]
  const item = source.items[from[1]]
  const targetList = lists[to[0]]
  const target = targetList.items[to[1]]
  const next = targetList.items[to[1] + (after ? 1 : 0)]
  if ((target.start >= item.start && target.start < item.end) || next === item) return text
  const textEnd = i => itemTextEnd(text, i)
  const itemEnd = textEnd(item)
  const prev = source.items[from[1] - 1]
  // the item and the gap after it go; the last item of a list takes the gap before it instead
  const cut = from[1] === source.items.length - 1 && prev ? [textEnd(prev), itemEnd] : [item.start, item.end]
  // the gap between the items it lands among: the one after the target, else the one before it
  const gapOf = i => text.slice(textEnd(i), i.end)
  const prevTarget = targetList.items[to[1] - 1]
  const gap = (target.end > textEnd(target) && to[1] < targetList.items.length - 1 ? gapOf(target) : prevTarget ? gapOf(prevTarget) : '\n').replace(/[^\n]/g, '') || '\n'
  // the item rewritten for its new list: indent, marker (a number is fixed below), sub-lines moved along
  const marker = i => text.slice(i.start).match(LIST_MARKER)
  const [whole, oldLead, , number] = marker(item)
  const [, newLead, bullet, , delimiter] = marker(targetList.items[0])
  const space = whole.slice(oldLead.length + (number ? number.length + 1 : 1)) || ' '
  const newMarker = targetList.ordered ? `${targetList.first}${delimiter}` : bullet
  const widthChange = newLead.length + newMarker.length - (oldLead.length + (number ? number.length + 1 : 1))
  const [first, ...rest] = text.slice(item.start, itemEnd).split('\n')
  const moved = [newLead + newMarker + space + first.slice(whole.length),
    ...rest.map(line => {
      const lead = line.startsWith(oldLead) ? newLead + line.slice(oldLead.length) : line
      if (!lead.trim()) return lead
      return widthChange > 0 ? ' '.repeat(widthChange) + lead : lead.replace(new RegExp(`^ {0,${-widthChange}}`), '')
    })].join('\n')
  const at = next ? next.start : textEnd(targetList.items.at(-1))
  const insert = next ? moved + gap : gap + moved
  const out = at > cut[0]
    ? text.slice(0, cut[0]) + text.slice(cut[1], at) + insert + text.slice(at)
    : text.slice(0, at) + insert + text.slice(at, cut[0]) + text.slice(cut[1])
  // renumber the ordered lists where the item left and where it landed
  const landed = at > cut[0] ? at - (cut[1] - cut[0]) : at
  const left = at > cut[0] ? cut[0] : cut[0] + insert.length
  return renumbered(out, [landed, left])
}

// `text` with the ordered lists around the offsets `points` numbered again from their first number (`first`: the one it had)
function renumbered(text, points, first) {
  let result = text
  const fixes = listsIn(text).filter(l => l.ordered && points.some(p => p >= l.items[0].start && p <= l.items.at(-1).end))
    .flatMap(l => l.items.map((it, k) => ({ it, number: (first ?? l.first) + k }))).sort((a, b) => b.it.start - a.it.start)
  for (const { it, number } of fixes) result = result.slice(0, it.start) + result.slice(it.start).replace(/^([ \t]*)\d+/, (_, sp) => sp + number)
  return result
}

// `text` without the item `from` ([list, item]; lists from listsIn), its sub-items with it (and the gap after it; the last
// item of a list takes the gap before it instead), the ordered list it was in numbered again
export function removeListItem(text, lists, from) {
  const { items } = lists[from[0]]
  const item = items[from[1]]
  const prev = items[from[1] - 1]
  const last = from[1] === items.length - 1
  const cut = last && prev ? [itemTextEnd(text, prev), itemTextEnd(text, item)] : [item.start, item.end]
  const before = text.slice(0, cut[0])
  // the list's only item: the blank lines around it go with it, the gap before it stays
  const after = prev || !last ? text.slice(cut[1]) : text.slice(cut[1]).replace(/^\n+/, '')
  return renumbered(after ? before + after : before.replace(/\n{2,}$/, '\n'), [cut[0]], lists[from[0]].first)
}

// `text` without the block at `at` of `blocks` (as moveBlock's), a heading's section with it, the gap after it (the last
// block takes the gap before it instead)
export const removeBlock = (text, blocks, at) => besideProperties(text, blocks, (text, blocks) => {
  const bodies = blocks.map(b => text.slice(b.start, b.end).replace(/\s+$/, ''))
  const [first, end] = blockSection(bodies, at)
  const stop = blocks[end - 1].start + bodies[end - 1].length
  if (end < blocks.length) return text.slice(0, blocks[first].start) + text.slice(blocks[end].start)
  const from = first ? blocks[first - 1].start + bodies[first - 1].length : blocks[first].start
  return text.slice(0, from) + text.slice(stop)
})

// `text` with its blocks edited (`edit(text, blocks)`), the properties under its heading kept out of it: they aren't a
// block, so they stay when the heading or what's under it moves or goes, under the heading the note then opens with, or on top
function besideProperties(text, blocks, edit) {
  const fm = frontMatter(text)
  if (!fm?.start) return edit(text, blocks)
  const gap = gapBefore(text, fm)
  const body = withoutFrontMatter(text)
  const at = offset => offset >= fm.end ? offset - (text.length - body.length) : Math.min(offset, fm.start - gap.length)
  const next = edit(body, blocks.map(b => ({ ...b, start: at(b.start), end: at(b.end) })))
  return next === body ? text : withBlockUnderTitle(next, text.slice(fm.start, fm.end), gap)
}

// A block's heading level (1-6), or 0 when it isn't a heading; whether it's a list
const headingLevel = body => /^ {0,3}(#{1,6})(?:[ \t]|$)/.exec(body)?.[1].length ?? 0
const isList = body => /^ {0,3}(?:[-*+]|\d+[.)])[ \t]/.test(body)

// The blocks a move of block `from` takes along: a heading takes its section, everything under it down to the next heading
// of its level or higher; any other block goes alone. [from, end)
export function blockSection(bodies, from) {
  const level = headingLevel(bodies[from])
  if (!level) return [from, from + 1]
  let end = from + 1
  while (end < bodies.length && !(headingLevel(bodies[end]) && headingLevel(bodies[end]) <= level)) end++
  return [from, end]
}

// `text` with the block at `from` of `blocks` ([{ start, end }] in order: the preview's top-level blocks, renderBlocks'
// data-src / data-len) moved to the place before block `at` (blocks.length: the end); a heading takes its section along
// (`blockSection`), and a place inside what moves changes nothing. A block's text is its markdown without the line breaks
// after it; what lies between blocks (blank lines, link definitions) stays where it was, at least a blank line next to a
// block that moved, so it never runs into its new neighbour, except between two lists, which are joined by a line break
// alone: one tight list (a blank line would merge them into a loose one, spaced apart)
export const moveBlock = (text, blocks, from, at) => besideProperties(text, blocks, (text, blocks) => {
  const bodies = blocks.map(b => text.slice(b.start, b.end).replace(/\s+$/, ''))
  const [first, end] = blockSection(bodies, from)
  if (at >= first && at <= end) return text
  const gaps = blocks.map((b, k) => text.slice(b.start + bodies[k].length, k + 1 < blocks.length ? blocks[k + 1].start : b.start + bodies[k].length))
  const moving = blocks.map((_, k) => k).slice(first, end)
  const order = blocks.map((_, k) => k).filter(k => k < first || k >= end)
  order.splice(at > first ? at - moving.length : at, 0, ...moving)
  const joined = order.map((k, i) => {
    if (i === order.length - 1) return bodies[k]
    const next = order[i + 1]
    const gap = gaps[i]
    const breaks = g => (g.match(/\n/g) ?? []).length
    // Neighbours that were already next to each other (a heading and what's under it) keep as many line breaks as they had
    const together = next === k + 1
    if (!together && isList(bodies[k]) && isList(bodies[next])) return bodies[k] + '\n'
    const least = together ? Math.min(2, breaks(gaps[k])) : 2
    return bodies[k] + (breaks(gap) >= least ? gap : gap.replace(/^[ \t]*\n?/, least === 2 ? '\n\n' : '\n'))
  }).join('')
  return text.slice(0, blocks[0].start) + joined + text.slice(blocks.at(-1).start + bodies.at(-1).length)
})

// Offsets of each task checkbox's mark (the " " or "x" in "- [ ]") in a
// block's markdown, in order. Only a box opening a list item counts, not
// "[x]" further along in its text.
const TASK = /^[ \t>]*(?:[-*+]|\d+[.)])[ \t]+\[[ xX]\]/gm
export const taskOffsets = raw => [...raw.matchAll(TASK)].map(m => m.index + m[0].length - 2)

// `text` with the checkbox at `offset` (taskOffsets) ticked or not; ticking an item takes its Important flag off
export function withTick(text, offset, checked) {
  const out = text.slice(0, offset) + (checked ? 'x' : ' ') + text.slice(offset + 1)
  if (!checked) return out
  const start = out.lastIndexOf('\n', offset) + 1
  const m = FLAGGED_LINE.exec(out.slice(start).split('\n', 1)[0])
  return m ? out.slice(0, start + m[1].length) + out.slice(start + m[0].length) : out
}

// The tag an item opens with (`- [ ] ==Important== Write it up`: Important), or null: the list item starting at `at`
export const itemTag = (text, at) => TAG_LINE.exec(text.slice(at).split('\n', 1)[0])?.[2] ?? null

// `text` with the list item starting at `at` opening with `tag` (in place of the one it has); when it has that one
// already, or `tag` is null, without a tag
export function withItemTag(text, at, tag) {
  const line = text.slice(at).split('\n', 1)[0]
  const had = TAG_LINE.exec(line)
  const lead = had ? had[1] : new RegExp(`^${ITEM_LEAD}`).exec(line)?.[0]
  if (lead === undefined) return text
  const end = at + (had ? had[0].length : lead.length)
  const name = tag?.trim()
  return text.slice(0, at + lead.length) + (name && name !== had?.[2] ? `==${name}== ` : '') + text.slice(end)
}

// The tags a note uses, outside its front matter and code fences, Important first when it's among them, the rest in the order they appear
export function noteTags(text) {
  const found = [...new Set([...blankFrontMatter(text).replace(FENCE, '').matchAll(/==([^=\n]+?)==/g)].map(m => m[1]))]
  return found.includes('Important') ? ['Important', ...found.filter(t => t !== 'Important')] : found
}

// `text` with the flag's old name ("==Up next==", before it was called Important) on list items renamed to the new one,
// outside the front matter and code fences; the same text when it has none. Settings offers it once for a repo's notes
const OLD_FLAGGED_LINE = new RegExp(`^(${ITEM_LEAD})==Up next==`)
export function withOldFlagRenamed(text) {
  const plain = blankFrontMatter(text).replace(FENCE, m => m.replace(/[^\n]/g, ' ')) // same length: front matter and code blanked
  const lines = plain.split('\n')
  return text.split('\n').map((line, i) => OLD_FLAGGED_LINE.test(lines[i]) ? line.replace(OLD_FLAGGED_LINE, '$1==Important==') : line).join('\n')
}

// The lines of a note's Important items, outside its front matter and code fences
const flaggedLines = text => blankFrontMatter(text).replace(FENCE, '').split('\n').filter(l => FLAGGED_LINE.test(l))

// The texts of a note's Important items (each its first line, after its marker and checkbox) in the note's order; a board card shows them
export const importantTexts = text => flaggedLines(text).map(l => l.replace(FLAGGED_LINE, '').trim()).filter(Boolean)

// { done, total } of a note's task checkboxes, outside its front matter and code fences
const FENCE = /^ {0,3}(`{3,}|~{3,})[\s\S]*?(?:^ {0,3}\1[ \t]*$|(?![\s\S]))/gm
export function taskProgress(text) {
  const marks = [...blankFrontMatter(text).replace(FENCE, '').matchAll(TASK)].map(m => m[0].at(-2))
  return { done: marks.filter(c => c !== ' ').length, total: marks.length }
}

const WORD_END = /[\p{L}\p{N}_'-]*$/u
const WORD_START = /^[\p{L}\p{N}_'-]*/u

// Offset in a block's markdown `raw` for a tap between rendered
// `textBefore` and `textAfter`: the same occurrence of the tapped word, at
// the same letter. 0 (block start) when the word can't be found.
export function tapOffset(raw, textBefore, textAfter) {
  const prefix = textBefore.match(WORD_END)[0]
  const word = prefix + textAfter.match(WORD_START)[0]
  if (!word) return 0
  const earlier = textBefore.slice(0, textBefore.length - prefix.length).split(word).length - 1
  let at = -1
  for (let i = 0; i <= earlier; i++) {
    at = raw.indexOf(word, at + 1)
    if (at === -1) return 0
  }
  return at + prefix.length
}

// The path in a link as written, decoded, without its ?query and #anchor; null when it can't be decoded
export function linkPath(target) {
  try { return decodeURIComponent(target.split(/[?#]/)[0]) } catch { return null }
}

// Repo path for a relative image src in the note at `notePath`, or null for
// external URLs.
export function resolveImage(notePath, src) {
  if (!src || /^([a-z][a-z0-9+.-]*:|\/\/|#)/i.test(src)) return null
  const rel = linkPath(src)
  if (rel === null) return null
  const parts = rel.startsWith('/') ? [] : notePath.split('/').slice(0, -1)
  for (const seg of rel.split('/')) {
    if (!seg || seg === '.') continue
    if (seg === '..') parts.pop()
    else parts.push(seg)
  }
  return parts.join('/')
}

const escapeHtml = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

// Inline markdown, matched left to right on escaped text. Each pattern is
// wrapped as a whole, markers included, so the text keeps its exact length.
const INLINE = [
  ['text-muted-foreground', /`[^`\n]+`/],
  ['text-primary-ink', /!?\[[^\]\n]*\]\([^)\n]*\)/],
  ['text-primary-ink', /https?:\/\/[^\s<)]+/],
  ['font-bold', /\*\*(?!\s)[^*\n]+?\*\*|__(?!\s)[^_\n]+?__/],
  ['italic', /(?<![\w*])\*(?![\s*])[^*\n]+?\*(?!\*)|(?<![\w_])_(?![\s_])[^_\n]+?_(?![\w_])/],
  ['line-through', /~~[^~\n]+~~/],
  ['underline', /&lt;u&gt;.+?&lt;\/u&gt;/],
]
const INLINE_RE = new RegExp(INLINE.map(([, re]) => `(${re.source})`).join('|'), 'g')

function highlightInline(line) {
  return line.replace(INLINE_RE, (match, ...groups) => {
    const kind = INLINE[groups.findIndex(g => g !== undefined)][0]
    return `<span class="${kind}">${match}</span>`
  })
}

// HTML for the styling layer behind the markdown editor: same characters as
// `text`, with links/images in the accent color and bold/italic/etc. styled.
// The indexes of `text`'s lines that set one of the properties `keys` in its front matter: the `key: value` line and its
// `- item` lines (none when it has no front matter; `typing`: a line half typed doesn't end it). The markdown editor greys them out and refuses typing that changes them (a planner's date and repeat).
export function keyLines(text, keys) {
  if (!keys.length) return []
  const lines = text.split('\n')
  const fm = frontMatter(text, true)
  if (!fm) return []
  const lineAt = offset => text.slice(0, offset).split('\n').length - 1
  const close = lineAt(fm.close)
  const out = []
  let inKey = false // the line belongs to one of `keys`
  for (let i = lineAt(fm.open); i < close; i++) {
    const m = lines[i].match(/^([^\s#-][^:]*):/) // a key never starts with "-": that's an item, indented or not
    if (m) inKey = keys.includes(m[1].trim())
    else if (!/^\s*-\s/.test(lines[i])) inKey = false
    if (inKey) out.push(i)
  }
  return out
}

// `locked`: property keys whose lines (keyLines) are greyed out, as they can't be edited here
export function highlightMarkdown(text, locked = []) {
  let inFence = false
  const greyed = new Set(keyLines(text, locked))
  const lines = text.split('\n').map((raw, i) => {
    const line = escapeHtml(raw)
    if (greyed.has(i)) return `<span class="text-muted-foreground/50">${line}</span>`
    if (/^\s*(```|~~~)/.test(raw)) {
      inFence = !inFence
      return `<span class="text-muted-foreground">${line}</span>`
    }
    if (inFence) return `<span class="text-muted-foreground">${line}</span>`
    if (/^#{1,6}\s/.test(raw)) return `<span class="font-bold">${highlightInline(line)}</span>`
    return highlightInline(line)
  })
  // A trailing space keeps a final empty line as tall as in the textarea
  return lines.join('\n') + ' '
}

// The lines of a note's items that open with another tag (`- ==N/A== Tanya`), outside its front matter and code fences, as
// the card shows them: the opening tag itself left off (like Important's), other tags' `==` taken off; none for an item with nothing after its tag
const TAGGED_LINE = new RegExp(`^(${ITEM_LEAD})==(?!Important==)[^=\\n]+==`)
export const taggedTexts = text => blankFrontMatter(text).replace(FENCE, '').split('\n').filter(l => TAGGED_LINE.test(l))
  .map(l => l.replace(TAG_LINE, '').replace(/==([^=\n]+?)==/g, '$1').trim()).filter(Boolean)
