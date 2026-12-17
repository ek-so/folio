import { frontMatter } from '@/lib/frontmatter.js'
import { isTechnical } from '@/lib/folderNotes.js'
import { SYMLINK_MODE } from '@/lib/links.js'
import { linkSpans } from '@/lib/markdown.js'

export const collectionsPath = id => `.folio/collections/${id}.json`

export function parseCollection(text) {
  let data
  try { data = JSON.parse(text) } catch { return null }
  if (typeof data?.folder !== 'string') return null
  return {
    folder: data.folder,
    hidden: Array.isArray(data.hidden) ? data.hidden.filter(href => typeof href === 'string') : [],
  }
}

export const writeCollection = (config, id, settings) =>
  config.write(collectionsPath(id), JSON.stringify(settings, null, 2) + '\n')

export function collectionLinks(folder, entries, notes) {
  const prefix = folder ? folder + '/' : ''
  const links = new Map()
  let missing = 0
  for (const [path, entry] of Object.entries(entries).sort(([a], [b]) => a.localeCompare(b))) {
    if (!path.startsWith(prefix) || !path.endsWith('.md') || isTechnical(path.slice(prefix.length)) || entry.mode === SYMLINK_MODE) continue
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

// Links under the subfolder of the selected folder their first note is in, then under that note: the folder's own first
// (group ''), then the subfolders by path, each with its whole path; notes by path. A link in several notes stays in the
// first one (`collectionLinks`)
export function groupLinks(links) {
  const groups = new Map()
  for (const link of links) {
    const files = groups.get(link.group) ?? new Map()
    files.set(link.file, [...(files.get(link.file) ?? []), link])
    groups.set(link.group, files)
  }
  return [...groups]
    .sort(([a], [b]) => (a === '' ? -1 : b === '' ? 1 : a.localeCompare(b)))
    .map(([group, files]) => ({
      group,
      files: [...files].sort(([a], [b]) => a.localeCompare(b)).map(([file, links]) => ({ file, links })),
    }))
}
