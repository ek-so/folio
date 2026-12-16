// Where a file dropped or pasted into a note goes, and the markdown that points to it. One rule: a note's files live in
// `.assets` in the note's own folder (never a parent's), linked as `.assets/name.ext`.
import { splitName } from './changes.js'
import { parentOf, imageMime } from './files.js'

const ASSETS = '.assets'

// The extension of a file (with its dot, lower case), from its name, else its type ("image/png" → ".png")
const extensionOf = file => {
  const [, ext] = splitName(file.name || '')
  if (ext) return ext.toLowerCase()
  const sub = (file.type || '').split('/')[1]
  return sub ? `.${sub.replace('svg+xml', 'svg').replace('jpeg', 'jpg')}` : ''
}

export const isImageFile = file => Boolean(file.type?.startsWith('image/') || imageMime(file.name || ''))

// The path wanted for `file` dropped into the note `notePath`: an image gets a name of its own (`image-<stamp>.png`:
// pasted screenshots have none worth keeping), any other file keeps its name. A taken name is numbered when it's placed.
export function assetPath(notePath, file, stamp) {
  const parent = parentOf(notePath)
  const name = isImageFile(file) ? `image-${stamp}${extensionOf(file)}` : file.name
  return `${parent ? parent + '/' : ''}${ASSETS}/${name}`
}

// The markdown for the file placed at `path` (inside its note's `.assets`): an image, or a link with the file's name
export function assetMarkdown(path, file) {
  const name = path.slice(path.lastIndexOf('/') + 1)
  const target = `${ASSETS}/${encodeURIComponent(name).replace(/[()]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase())}`
  return isImageFile(file) ? `![](${target})` : `[${file.name.replace(/[[\]]/g, '\\$&')}](${target})`
}
