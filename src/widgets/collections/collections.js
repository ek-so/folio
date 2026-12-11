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
  for (const [path, entry] of Object.entries(entries)) {
    if (!path.startsWith(prefix) || !path.endsWith('.md') || isTechnical(path.slice(prefix.length)) || entry.mode === SYMLINK_MODE) continue
    const text = notes[path]
    if (text === undefined) { missing++; continue }
    const values = (frontMatter(text)?.props ?? []).flatMap(prop => prop.value)
    const spans = [...linkSpans(text), ...values.flatMap(linkSpans)]
    for (const { href, label, bare } of spans) {
      if (!/^https?:\/\//i.test(href)) continue
      let url
      try { url = new URL(href) } catch { continue }
      if (links.has(url.href)) continue
      links.set(url.href, { href: url.href, label: (!bare && label.trim()) || url.hostname, hostname: url.hostname })
    }
  }
  return { links: [...links.values()], missing }
}
