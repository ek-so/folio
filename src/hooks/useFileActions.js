import { toast } from 'sonner'
import { editNote, nameError, renameTarget, renameError, duplicate, virtualFiles, freePath } from '../lib/changes.js'
import { withNoteTitle, copyTitled } from '../lib/frontmatter.js'
import { fileItem } from '../lib/folderNotes.js'
import { movedTrails } from '../lib/views.js'
import { SYMLINK_MODE } from '../lib/links.js'

export function useFileActions({ repo, links, guarded, relocated, trails, followTrails, filesOf, freeTarget, repoName, tables }) {
  const { update, virtual, changes } = repo

  // Rename or move `item` to path `to`; the open folder / note follows it
  // `then` (ch => ch): a change made after the move, to the item at its new path
  function relocate(item, to, then = ch => ch) {
    window.dispatchEvent(new Event('folio:flush')) // typing in an open note first
    update(ch => then(relocated(ch, item, to)))
    followTrails(movedTrails(trails, item.path, to)) // the same files and folders, not newly opened ones
  }

  // `title`: a note's new title (undefined: unchanged), written into the note in the same change as the rename
  function handleRename(item, name, title) {
    const to = renameTarget(item, name)
    const retitle = title === undefined ? undefined : guarded(ch => editNote(ch, repo.remote?.files ?? {}, to, t => withNoteTitle(t, title), links.remoteText))
    if (to === item.path && !nameError(name)) { // only its title changed
      if (retitle) { window.dispatchEvent(new Event('folio:flush')); update(retitle) } // typing in an open note first
      return null
    }
    const error = nameError(name) || renameError(changes, virtual, item, to)
    if (error) return error
    relocate(item, to, retitle)
    return null
  }

  function handleMove(item, targetFolder) {
    const to = targetFolder ? `${targetFolder}/${item.name}` : item.name
    const error = renameError(changes, virtual, item, to)
    if (error) return error
    relocate(item, to)
    return null
  }

  // A move by drag and drop (file list): a refusal shows as a toast
  function handleDropMove(item, targetFolder) {
    const error = handleMove(item, targetFolder)
    if (error) toast.error(error)
  }

  // Files moved in one step, each right into its folder (`targets`: [path, folder]; a taken
  // name gets a number: "x 2.md"); links and widgets follow, like any move
  function moveAll(targets) {
    window.dispatchEvent(new Event('folio:flush'))
    const moves = []
    update(ch => {
      let next = ch
      for (const [path, folder] of targets) {
        const item = fileItem(path)
        const to = freeTarget(next, item, (folder ? folder + '/' : '') + item.name)
        if (to !== path) { next = relocated(next, item, to); moves.push([path, to]) }
      }
      return next
    })
    followTrails(moves.reduce((t, [from, to]) => movedTrails(t, from, to), trails))
  }

  // Where a file or folder is on GitHub (Open on GitHub): its place as GitHub has it (before a rename or move here; a
  // folder's, found through a file in it that GitHub has), undefined when GitHub doesn't have it yet
  function githubUrl(item) {
    const remote = repo.remote
    if (!remote) return undefined
    const orig = item.type === 'dir' ? origFolder(item.path, remote.files) : virtual[item.path]?.orig
    const there = item.type === 'dir' ? Object.keys(remote.files).some(p => p.startsWith(orig + '/')) : orig in remote.files
    if (!there) return undefined
    const encoded = [remote.branch, ...orig.split('/')].map(encodeURIComponent).join('/')
    return `https://github.com/${repoName}/${item.type === 'dir' ? 'tree' : 'blob'}/${encoded}`
  }

  // The folder `path` as GitHub has it: where a file in it that GitHub has came from, less the file's place in the folder
  function origFolder(path, remoteFiles) {
    for (const [p, entry] of Object.entries(virtual)) {
      const rest = p.slice(path.length)
      if (p.startsWith(path + '/') && entry.orig in remoteFiles && entry.orig.endsWith(rest)) return entry.orig.slice(0, -rest.length)
    }
    return path
  }

  // A copy of the file `item` next to it ("x 2.md"; a note's title gets " (copy)"); a symlink isn't copied (a toast says so).
  // Its tables' columns and sorts are the same in the copy (lib/tables.js)
  function handleDuplicate(item) {
    const entry = virtual[item.path]
    if (!entry) return
    if (entry.mode === SYMLINK_MODE) return toast.error("A symlink can't be duplicated.")
    window.dispatchEvent(new Event('folio:flush')) // typing in an open note first
    update(ch => {
      const from = virtualFiles(repo.remote?.files ?? {}, ch)[item.path]
      const text = item.path.endsWith('.md') ? ch.edits[from.orig] ?? links.remoteText(from.sha) : undefined // a note not on this device: the same bytes
      const to = freePath(ch, filesOf(ch), item.path)
      return tables.copied(item.path, to)(duplicate(ch, repo.remote?.files ?? {}, from, to, text === undefined ? undefined : copyTitled(text)))
    })
  }

  return { relocate, handleRename, handleMove, handleDropMove, moveAll, githubUrl, handleDuplicate }
}
