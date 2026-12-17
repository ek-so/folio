import { toast } from 'sonner'
import { storage } from '../lib/storage.js'
import { fileItem } from '../lib/folderNotes.js'
import { editNote } from '../lib/changes.js'
import { plural } from '../lib/plural.js'

export function widgetFileServices({
  viewsReady, repo, locks, shown, allFolders, links, repoName,
  config, uploads, tagColors, scopeFor, guarded, handleMove, moveAll,
  lockedIn, archive, unarchive, createFolder, setNewFile, noteToAdd,
}) {
  const { virtual, update } = repo
  // All a widget gets from the app (widgets/index.js): what the repo holds, the
  // settings files, and the app's own ways to change and open files
  return {
    canEdit: viewsReady && !!repo.remote,
    // Locked files (lib/locks.js): `locked(path)` (Lock / Unlock is in every file's ⋯, ItemMenu)
    locked: path => locks.isLocked(path),
    files: Object.keys(shown),
    entries: shown, // path → entry, as a note's preview wants them (its images and links)
    folders: allFolders,
    notes: links.notes,
    remoteFiles: repo.remote?.files ?? {},
    remoteText: links.remoteText,
    repoName: repoName?.split('/')[1] ?? '',
    config,
    previewEntry: path => virtual[path],
    savePreview: (file, path) => uploads.storeFile(file, path, true, () => {
      if (storage.getRepo() !== repoName) throw new Error('The preview repository has changed.')
      if (locks.isLocked(path)) throw new Error('This preview image is locked.')
    }),
    tagColors,
    scopeFor,
    update: fn => update(guarded(fn)), // a widget never edits a locked note
    // A move that's refused shows as a toast; true when it's done
    move: (item, folder) => { const error = handleMove(item, folder); if (error) toast.error(error); return !error },
    moveAll,
    // Several files to the archive at once (a board column's cards), told in one toast; locked ones stay, told in another
    removeAll: items => {
      const locked = items.filter(lockedIn)
      const moved = items.filter(item => !lockedIn(item) && archive(item))
      if (moved.length) toast.success(`${plural(moved.length, 'file')} moved to the archive`)
      if (locked.length) toast.error(`${plural(locked.length, 'locked file')} kept. Unlock ${locked.length === 1 ? 'it' : 'them'} to remove ${locked.length === 1 ? 'it' : 'them'}.`)
    },
    createFolder: (parent, name) => createFolder(parent, name),
    // `keys`: the properties it starts with, empty; `stay`: don't open it
    newNote: (folder, { keys, values, stay, date } = {}) => setNewFile({ folder, kind: 'note', keys, values, stay, date }),
    // A Pinned widget's new note, made in one step with the widget (noteToAdd)
    addNote: (folder, name, title, body) => noteToAdd(folder, name, [], title, {}, body),
    // A note's text changed by `edit(text)` as a local change (a Links collection's new link); nothing for a locked note
    editNoteText: (path, edit) => update(guarded(ch => editNote(ch, repo.remote?.files ?? {}, path, edit, links.remoteText))),
    // A done note archived (archive): `edit` applied to its text first, in the same step. { to: its new path, text: its
    // text as it was archived (with the typing flushed first), for an undo }, or null when it's locked
    archive: (path, edit) => archive(fileItem(path), edit),
    unarchive: (from, to, text) => unarchive(fileItem(from), to, text),
  }
}
