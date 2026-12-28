import { frontMatter } from '@/lib/frontmatter.js'
import { isTechnical } from '@/lib/folderNotes.js'
import { SYMLINK_MODE } from '@/lib/links.js'
import { linkSpans } from '@/lib/markdown.js'

const dirOf = path => path.split('/').slice(0, -1).join('/')

export const collectionsPath = id => `.folio/collections/${id}.json`

// A collection reads the notes of a folder (`folder`) or one note (`file`, its path; then `folder` is the one it's in,
// which its links' paths and previews are relative to)
export function parseCollection(text) {
  let data
  try { data = JSON.parse(text) } catch { return null }
  const file = typeof data?.file === 'string' && data.file ? data.file : undefined
  if (!file && typeof data?.folder !== 'string') return null
  return {
    ...(file ? { file, folder: dirOf(file) } : { folder: data.folder }),
    hiddenPaths: Array.isArray(data.hiddenPaths) ? data.hiddenPaths.filter(path => typeof path === 'string' && path) : [],
    hidden: Array.isArray(data.hidden) ? data.hidden.filter(href => typeof href === 'string') : [],
    closed: Array.isArray(data.closed) ? data.closed.filter(key => typeof key === 'string') : [],
  }
}

// Saved with its note (`file`) or its folder, never both
export const writeCollection = (config, id, { file, folder, ...rest }) =>
  config.write(collectionsPath(id), JSON.stringify(file ? { file, ...rest } : { folder, ...rest }, null, 2) + '\n')

export function collectionLinks(folder, entries, notes, only, hiddenPaths = []) {
  const prefix = folder ? folder + '/' : ''
  const links = new Map()
  let missing = 0
  for (const [path, entry] of Object.entries(entries).sort(([a], [b]) => a.localeCompare(b))) {
    if (only ? path !== only : !path.startsWith(prefix) || isTechnical(path.slice(prefix.length))) continue
    if (!path.endsWith('.md') || entry.mode === SYMLINK_MODE) continue
    // Skip before deduplication so a visible note can still show the same URL.
    if (hiddenPaths.some(key => key.endsWith('/') ? path.startsWith(key) : path === key)) continue
    const text = notes[path]
    const group = path.slice(prefix.length).split('/').slice(0, -1).join('/')
    if (text === undefined) { missing++; continue }
    const values = (frontMatter(text)?.props ?? []).flatMap(prop => prop.value)
    const spans = [...linkSpans(text), ...values.flatMap(linkSpans)]
    for (const { href, label, bare } of spans) {
      if (!/^https?:\/\//i.test(href)) continue
      let url
      try { url = new URL(href) } catch { continue }
      if (links.has(url.href)) continue
      links.set(url.href, { href: url.href, label: (!bare && label.trim()) || url.hostname, hostname: url.hostname, group, file: path.slice(prefix.length) })
    }
  }
  return { links: [...links.values()], missing }
}

// Keep full relative paths for saved state, including parents with no notes of their own.
export function groupLinks(links) {
  const node = group => ({ group, files: new Map(), children: new Map() })
  const root = node('')
  for (const link of links) {
    let dir = root
    for (const name of link.group ? link.group.split('/') : []) {
      if (!dir.children.has(name)) dir.children.set(name, node(dir.group ? dir.group + '/' + name : name))
      dir = dir.children.get(name)
    }
    if (!dir.files.has(link.file)) dir.files.set(link.file, [])
    dir.files.get(link.file).push(link)
  }
  const sorted = map => [...map].sort(([a], [b]) => a.localeCompare(b))
  const tree = ({ group, files, children }) => ({
    group,
    files: sorted(files).map(([file, links]) => ({ file, links })),
    children: sorted(children).map(([, child]) => tree(child)),
  })
  return tree(root)
}

// Only top-level rows determine visibility of Collapse all. Close every descendant too.
export function collapseKeys(root, closed) {
  const keys = []
  function collect({ group, files, children }) {
    if (group) keys.push(`d:${group}`)
    for (const { file } of files) keys.push(`f:${file}`)
    children.forEach(collect)
  }
  if (root.files.some(({ file }) => !closed.has(`f:${file}`)) ||
      root.children.some(({ group }) => !closed.has(`d:${group}`))) collect(root)
  return keys
}

// The web address a typed or dropped text is, as the collection keys links (`URL#href`), or null. A bare "example.com/x"
// gets https://
export function webLink(input) {
  const text = input.trim()
  if (!text || /\s/.test(text)) return null
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`)
    return /^https?:$/.test(url.protocol) && url.hostname.includes('.') ? url.href : null
  } catch { return null }
}

// Use only the origin, without credentials, the note's link path or its query.
export const siteIcon = href => `${new URL(href).origin}/favicon.ico`

// The link as written in a note: [title](href), or the bare address without a title (brackets in a title are escaped)
export const linkText = (href, title = '') => title.trim() ? `[${title.trim().replace(/([[\]\\])/g, '\\$1')}](${href})` : href

// A note's `text` with a link, as `written`, added as a list item at its end
export const withWritten = (text, written) => `${text.replace(/(?:\r?\n[ \t]*)+$/, '')}${text.trim() ? '\n' : ''}- ${written}\n`

// A note's `text` with the link added as a list item at its end
export const withLink = (text, href, title) => withWritten(text, linkText(href, title))

// Where in `folder` a link can go, as the rows of its structure in tree order: { kind: 'folder' | 'file' | 'new', path, depth }.
// Each folder (the selected one without a row of its own) lists its notes, then New note, then its subfolders. Technical
// folders, symlinks and other files are left out
export function destinationRows(folder, entries, folders, query = '') {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length) folder = '' // Search the whole repository, independent of the collection.
  const prefix = folder ? folder + '/' : ''
  const inside = path => path.startsWith(prefix) && !isTechnical(path.slice(prefix.length))
  const dirs = folders.filter(f => f !== folder && inside(f))
  const notes = Object.entries(entries).filter(([path, entry]) => path.endsWith('.md') && entry.mode !== SYMLINK_MODE && inside(path)).map(([path]) => path)
  if (words.length) {
    return notes.filter(path => words.every(word => path.toLowerCase().includes(word)))
      .sort((a, b) => a.localeCompare(b))
      .map(path => ({ kind: 'file', path, depth: 0, description: dirOf(path) || '/' }))
  }
  const rows = []
  const walk = (dir, depth) => {
    if (dir !== folder) rows.push({ kind: 'folder', path: dir, depth: depth - 1 })
    for (const path of notes.filter(n => dirOf(n) === dir).sort((a, b) => a.localeCompare(b))) rows.push({ kind: 'file', path, depth })
    rows.push({ kind: 'new', path: dir, depth })
    for (const child of dirs.filter(d => dirOf(d) === dir).sort((a, b) => a.localeCompare(b))) walk(child, depth + 1)
  }
  walk(folder, 0)
  return rows
}

// Where a dragged link lands, of the notes and folders under the pointer (`targets`: { kind, path }, one inside another): the
// innermost, or null when that's the note it's in (`from`) or that note's own folder
export function dropTarget(targets, from) {
  const inner = targets.reduce((best, target) => !best || target.path.length > best.path.length ? target : best, null)
  return inner && inner.path !== from && inner.path !== dirOf(from) ? inner : null
}

// The links that match every word of `query` (any case) in their title, address, note or folder; all of them for no words
export function filterLinks(links, query) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  return words.length
    ? links.filter(link => { const text = `${link.label} ${link.href} ${link.file} ${link.group}`.toLowerCase(); return words.every(w => text.includes(w)) })
    : links
}

// A note's `text` without the web link `href` (as `collectionLinks` keys it) in its body: a line holding only the link
// (a list item, a quote…) goes whole, a link inside a sentence leaves the sentence. A link in a property is left alone
export function withoutLink(text, href) {
  const spans = linkSpans(text).filter(span => { try { return new URL(span.href).href === href } catch { return false } })
  let next = text
  for (const { start, end } of spans.reverse()) {
    const lineStart = next.lastIndexOf('\n', start - 1) + 1
    const found = next.indexOf('\n', end)
    const lineEnd = found === -1 ? next.length : found
    const rest = next.slice(lineStart, start) + next.slice(end, lineEnd)
    next = /^\s*(?:>\s*)*(?:[-*+]|\d+[.)])?\s*$/.test(rest)
      ? next.slice(0, lineStart) + next.slice(found === -1 ? lineEnd : lineEnd + 1)
      : next.slice(0, start) + next.slice(end)
  }
  return next
}

// A note's `text` with every body occurrence of the web link `href` (as `collectionLinks` keys it) rewritten as
// [title](address), or bare when `title` is empty; the address stays as written, or becomes `newHref`. A link in a
// property is left alone
export function withLinkEdited(text, href, title, newHref) {
  const spans = linkSpans(text).filter(span => { try { return new URL(span.href).href === href } catch { return false } })
  return spans.reverse().reduce((next, { start, end, href: written }) => next.slice(0, start) + linkText(newHref ?? written, title) + next.slice(end), text)
}

const matches = (span, href) => { try { return new URL(span.href).href === href } catch { return false } }

// The first body occurrence of the web link `href` in `text`, as written there ("[title](address)", "<address>" or the bare
// address), or null; so it can be written elsewhere as it is. A link in a property isn't found
export function writtenLink(text, href) {
  const span = linkSpans(text).find(s => matches(s, href))
  return span ? text.slice(span.start, span.end) : null
}

// Whether the body of `text` has the web link `href`
export const hasLink = (text, href) => linkSpans(text).some(span => matches(span, href))
