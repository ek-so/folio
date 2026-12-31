import { resolveImage, linkPath, linkText } from './markdown.js'
import { fileName } from './files.js'

// Internal markdown links between files in the repo: finding them, the
// backlink / broken-link index, and rewriting them when files move.
// Only regular markdown links — [text](path), ![alt](path) and reference
// definitions [id]: path. Links inside code are ignored.

// The text of a link may hold brackets, escaped (\[) or in pairs ([draft]), but not another link
const INLINE_LINK = /(!?)\[((?:\\[^\n]|\[[^[\]\n]*\](?!\()|[^\\[\]\n])*)\]\([ \t]*(<[^>\n]*>|[^)\s]+)(?:[ \t]+"[^"\n]*")?[ \t]*\)/dg
const REF_DEF = /^ {0,3}\[[^\]\n]+\]:[ \t]*(<[^>\n]*>|\S+)/dgm
const FENCE = /^ {0,3}(`{3,}|~{3,})/
// An inline code span: a run of backticks, up to the next run of the same length
const CODE_SPAN = /(`+)(?!`)[^\n]*?(?<!`)\1(?!`)/g

// Same text with code (fenced blocks, inline spans) blanked out, so offsets
// still match the original. A fence closes only with the same character, at least as many
function maskCode(md) {
  let open = null // the fence that opened the block we're in
  return md.split(/(?<=\n)/).map(line => {
    const blank = () => line.replace(/[^\n]/g, ' ')
    const fence = line.match(FENCE)?.[1]
    if (open) {
      if (fence && fence[0] === open[0] && fence.length >= open.length && !line.slice(line.indexOf(fence) + fence.length).trim()) open = null
      return blank()
    }
    if (fence) { open = fence; return blank() }
    return line.replace(CODE_SPAN, m => ' '.repeat(m.length))
  }).join('')
}

// Every link in a note: { target, angle, targetStart, targetEnd,
// text, textStart, textEnd, start, end } (text is null for reference definitions; start / end: the whole link).
// `target` is the path as written, without <…>.
export function extractLinks(md) {
  const masked = maskCode(md)
  const links = []
  for (const m of masked.matchAll(INLINE_LINK)) {
    const [ts, te] = m.indices[3]
    const [xs, xe] = m.indices[2]
    links.push(link(md, ts, te, { text: md.slice(xs, xe), textStart: xs, textEnd: xe, start: m.index, end: m.index + m[0].length }))
  }
  for (const m of masked.matchAll(REF_DEF)) {
    const [ts, te] = m.indices[1]
    links.push(link(md, ts, te, { text: null, start: m.index, end: m.index + m[0].length }))
  }
  return links.sort((a, b) => a.targetStart - b.targetStart)
}

function link(md, ts, te, rest) {
  const raw = md.slice(ts, te)
  const angle = raw.startsWith('<')
  return { target: angle ? raw.slice(1, -1) : raw, angle, targetStart: ts, targetEnd: te, ...rest }
}

// What a repo path points to: { kind: 'note' | 'file' | 'folder', path },
// or null. Links may omit ".md".
export function linkTarget(repoPath, files) {
  for (const candidate of [repoPath, repoPath + '.md']) {
    if (files[candidate]) return { kind: candidate.endsWith('.md') ? 'note' : 'file', path: candidate }
  }
  if (Object.keys(files).some(p => p.startsWith(repoPath + '/'))) return { kind: 'folder', path: repoPath }
  return null
}

// Git stores a symlink as a blob with this mode; its content is the target path
export const SYMLINK_MODE = '120000'

// Where the symlink at `linkPath` (content `target`) points in `files`:
// { kind: 'note' | 'file' | 'folder', path }, or { error: 'outside' } (absolute,
// or above the repo root) or { error: 'missing' }. A link to a link is followed.
export function resolveSymlink(linkPath, target, files, texts = {}, hops = 0) {
  const raw = target.trim()
  if (!raw || raw.startsWith('/') || hops > 5) return { error: hops > 5 ? 'missing' : 'outside' }
  const parts = linkPath.split('/').slice(0, -1)
  for (const seg of raw.split('/')) {
    if (!seg || seg === '.') continue
    if (seg === '..') { if (!parts.length) return { error: 'outside' }; parts.pop() }
    else parts.push(seg)
  }
  const path = parts.join('/')
  const entry = files[path]
  if (entry?.mode === SYMLINK_MODE) {
    return texts[path] === undefined ? { error: 'missing' } : resolveSymlink(path, texts[path], files, texts, hops + 1)
  }
  if (entry) return { kind: path.endsWith('.md') ? 'note' : 'file', path }
  if (Object.keys(files).some(p => p.startsWith(path + '/'))) return { kind: 'folder', path }
  return { error: 'missing' }
}

const lineAt = (md, offset) => {
  const start = md.lastIndexOf('\n', offset - 1) + 1
  const end = md.indexOf('\n', offset)
  return md.slice(start, end === -1 ? md.length : end).trim()
}

// A note's links with what doesn't depend on the other files: [{ link, repoPath, line }]
const noteLinks = (from, text) => extractLinks(text).flatMap(l => {
  const repoPath = resolveImage(from, l.target)
  return repoPath === null ? [] : [{ link: l, repoPath, line: lineAt(text, l.targetStart) }]
})

// Backlinks (target path -> [{ from, line }]) and broken links
// ([{ from, line, link }]) across all `notes` ({ path: text }). `memo` (a Map kept between calls) holds each note's
// links by its text, so only notes that changed are read again; what they point to is always looked up anew.
export function buildIndex(notes, files, memo = new Map()) {
  const backlinks = {}
  const broken = []
  for (const [from, text] of Object.entries(notes)) {
    let known = memo.get(from)
    if (known?.text !== text) memo.set(from, known = { text, links: noteLinks(from, text) })
    for (const { link: l, repoPath, line } of known.links) {
      const target = linkTarget(repoPath, files)
      if (!target) broken.push({ from, line, link: l })
      else if (target.path !== from) (backlinks[target.path] ||= []).push({ from, line })
    }
  }
  for (const path of memo.keys()) if (!(path in notes)) memo.delete(path) // gone or renamed: forgotten
  return { backlinks, broken }
}

const dirOf = path => path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : ''
const baseOf = path => path.split('/').pop()

function relative(fromDir, to) {
  const from = fromDir ? fromDir.split('/') : []
  const parts = to.split('/')
  let common = 0
  while (common < from.length && common < parts.length - 1 && from[common] === parts[common]) common++
  return [...Array(from.length - common).fill('..'), ...parts.slice(common)].join('/')
}

// `newPath` written as a link from `notePath`, in the style of `oldTarget`:
// relative or /absolute, ./ prefix, with or without ".md", encoded or <…>,
// keeping any #anchor or ?query. What would end the path early in the new name (# ? and, outside <…>, brackets) is encoded.
function formatTarget(oldTarget, angle, newPath, notePath) {
  const cut = oldTarget.search(/[?#]/)
  const oldPath = cut === -1 ? oldTarget : oldTarget.slice(0, cut)
  const suffix = cut === -1 ? '' : oldTarget.slice(cut)
  let out = oldPath.startsWith('/') ? '/' + newPath : relative(dirOf(notePath), newPath)
  if (oldPath.startsWith('./') && !out.startsWith('../')) out = './' + out
  if (!/\.md$/i.test(linkPath(oldPath) ?? oldPath) && /\.md$/.test(out)) out = out.slice(0, -3)
  if (angle) return `<${out.replace(/[%?#<>]/g, encodeURIComponent)}${suffix}>`
  const encode = oldPath.includes('%') || /[\s%?#()]/.test(out)
  return (encode ? encodeURI(out).replace(/[?#()]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase()) : out) + suffix
}

// `text` of the note that was at `oldNotePath` and is now at `newNotePath`,
// after files moved as described by `mapPath(oldPath) -> newPath`. Links are
// resolved against `files` from before the move. Link text equal to the old
// name (with or without extension) becomes the new name.
export function rewriteLinks(text, oldNotePath, newNotePath, mapPath, files) {
  let out = text
  for (const l of extractLinks(text).reverse()) {
    const repoPath = resolveImage(oldNotePath, l.target)
    if (repoPath === null) continue
    const target = linkTarget(repoPath, files)
    const oldPath = target ? target.path : repoPath
    const newPath = mapPath(oldPath)
    if (newPath === oldPath && newNotePath === oldNotePath) continue
    const written = formatTarget(l.target, l.angle, newPath, newNotePath)
    const raw = out.slice(l.targetStart, l.targetEnd)
    if (written !== raw) out = out.slice(0, l.targetStart) + written + out.slice(l.targetEnd)
    if (l.text !== null && baseOf(newPath) !== baseOf(oldPath)) {
      const shown = l.text.replace(/\\([[\]])/g, '$1')
      const renamed = shown === fileName(oldPath) ? fileName(newPath)
        : shown === baseOf(oldPath) ? baseOf(newPath) : null
      if (renamed !== null) out = out.slice(0, l.textStart) + linkText(renamed) + out.slice(l.textEnd)
    }
  }
  return out
}

// Point one broken link (from extractLinks on `text`) at `newPath`.
export function retargetLink(text, notePath, l, newPath) {
  const written = formatTarget(l.target, l.angle, newPath, notePath)
  return text.slice(0, l.targetStart) + written + text.slice(l.targetEnd)
}

// One link (from extractLinks on `text`) taken out, its text kept: [text](x) becomes text; a reference
// definition's line goes as a whole
export function unlinked(text, l) {
  if (l.text !== null) return text.slice(0, l.start) + l.text + text.slice(l.end)
  const end = text.indexOf('\n', l.end)
  return text.slice(0, l.start) + (end === -1 ? '' : text.slice(end + 1))
}

// The name a link points to, without its folders, ?query or #anchor ('' when none)
const targetName = l => baseOf(linkPath(l.target) ?? l.target.split(/[?#]/)[0])

// A path in or to something hidden (a name starting with ".": .folio, .archive, .gitkeep)
export const hidden = path => path.split('/').some(part => part.startsWith('.'))

// The files a broken link probably meant: same name (".md" optional) somewhere else in the repo, never a hidden one
// (a copy in the archive)
function sameName(l, files) {
  const name = targetName(l)
  return name ? Object.keys(files).filter(p => !hidden(p) && (baseOf(p) === name || baseOf(p) === name + '.md')) : []
}

// The one file a broken link probably meant. Null if none or several match.
export function suggestFix(l, files) {
  const matches = sameName(l, files)
  return matches.length === 1 ? matches[0] : null
}

// What Choose file… offers before anything is typed for a broken link in `from`: the files with its name, then
// those whose names start with or hold it (linkTargets)
export function fixCandidates(l, from, files, limit = 12) {
  const name = targetName(l).replace(/\.md$/i, '')
  const same = sameName(l, files)
  const near = name ? linkTargets(Object.keys(files), name, from, limit) : []
  return [...new Set([...same, ...near])].filter(p => p !== from).slice(0, limit)
}

// Where a note would make a broken link in `from` work: the path it points to (".md" added when it has no
// extension). Null when it points to another kind of file (an image), nowhere in the repo, or somewhere hidden (the
// app's settings in .folio/ hold no notes)
export function missingNotePath(from, l) {
  const path = resolveImage(from, l.target)
  if (!path || hidden(path)) return null
  if (/\.md$/i.test(path)) return path
  return /\.[^./]+$/.test(baseOf(path)) ? null : path + '.md'
}

// Typing a link in the editor: `[[` and what follows it on its line, up to the caret: { from, to, query } (`to` takes in
// a `]]` right after the caret), or null
export function typedLink(text, caret) {
  const m = text.slice(0, caret).match(/\[\[([^[\]\n]*)$/)
  if (!m) return null
  return { from: caret - m[0].length, to: caret + (text.startsWith(']]', caret) ? 2 : 0), query: m[1] }
}

// The files, and `folders`, a typed link can point to, best first: the name that is `query`, then names starting with
// it, then names, then paths holding it (any case), files before folders that match as well; never `self` or anything
// hidden (a name starting with ".": .folio, .archive, .gitkeep), nor a folder with a note of its name next to it: a link
// may omit ".md", so it would open the note (linkTarget)
export function linkTargets(paths, query, self, limit = 8, folders = []) {
  const q = query.trim().toLowerCase()
  const ranked = []
  const notes = new Set(paths)
  const reachable = folders.filter(f => !notes.has(f + '.md'))
  for (const [path, dir] of [...paths.map(p => [p, 0]), ...reachable.map(f => [f, 1])]) {
    if (path === self || hidden(path)) continue
    const name = fileName(path).toLowerCase()
    const rank = name === q ? 0 : name.startsWith(q) ? 1 : name.includes(q) ? 2 : path.toLowerCase().includes(q) ? 3 : -1
    if (rank >= 0) ranked.push([rank, dir, path])
  }
  return ranked.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2].localeCompare(b[2])).slice(0, limit).map(([, , path]) => path)
}
