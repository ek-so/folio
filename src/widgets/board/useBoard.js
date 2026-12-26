import { boardPath, parseBoard, serializeBoard, boardColumns, withStatus, placeCard, moveColumn, columnNameError, addedColumn, changedBoardValue, groupedBy, renamedBoardProperty, removedSort, restoredSort, orderedBoardValues, renamedValueOrder, LOOSE } from './board.js'
import { fileItem, withNoteKeys } from '@/lib/folderNotes.js'
import { useFolderNotes } from '@/hooks/useFolderNotes.js'
import { editNote } from '@/lib/changes.js'
import { DESCRIPTION, withoutValue } from '@/lib/frontmatter.js'
import { inOrder } from '@/lib/propertySort.js'

// `ch` with `edit(text)` applied to each note in `paths`
const editAll = (services, paths, edit) => ch => paths.reduce(
  (next, path) => editNote(next, services.remoteFiles, path, edit, services.remoteText), ch)

// A card dropped at `index` in `column`: the order is saved, and a card dropped in
// another column gets that column as its grouping property's value, in the same step. Used by the
// board's drops and its menus, and by an open card's file menu (index.js). Returns undo() when the drop made the board
// sort manually (it was sorted by a property), which puts back the sort and the order it had, else null.
export function placeCardVia(services, id, board, data, path, column, index) {
  const { board: next, status, sorted } = placeCard(board, data, path, column, index)
  services.update(ch => {
    const saved = services.config.write(boardPath(id), serializeBoard(next))(ch)
    return status === null ? saved : editAll(services, [path], t => withStatus(t, board.group, status))(saved)
  })
  return sorted ? () => services.update(ch => {
    const text = services.config.readIn(ch, boardPath(id))
    const now = typeof text === 'string' ? parseBoard(text) : null
    return now ? services.config.write(boardPath(id), serializeBoard(restoredSort(now, board)))(ch) : ch
  }) : null
}

// Board `id` as its widget shows and changes it, through the app's `services`:
// `ready` (its settings are read), `board` (null when they can't be), `data`
// (boardColumns), and what the board can do. Every change goes through
// the app's own pipeline (services.update and its file actions).
export function useBoard(id, services) {
  const { config, update, files } = services
  const file = config.read(boardPath(id))
  const board = file.ready && file.text !== undefined ? parseBoard(file.text) : null
  const data = board && boardColumns(board, files, services.notes)
  const write = next => config.write(boardPath(id), serializeBoard(next))
  const save = next => update(write(next))
  const notes = useFolderNotes(services, board ? board.folder : null)

  return {
    ready: file.ready,
    board,
    data,
    // A card dropped at `index` in `column`: the order is saved, and a card dropped in
    // another column gets its status
    placeCard: (path, column, index) => placeCardVia(services, id, board, data, path, column, index),
    // How a column's cards are ordered: 'manual', or a property's "property:<key>" (the saved order is kept for when manual is picked again)
    setSort: sort => save({ ...board, sort }),
    moveColumn: (name, index) => {
      const next = moveColumn(board, data, name, index)
      save(orderedBoardValues(next, board.group, next.columns))
    },
    // The properties cards show; a newly chosen one is added, empty, to the board's notes that lack it
    setProperties: keys => notes.showProperties(keys, board.properties, write({ ...board, properties: keys })),
    // Toggle visibility without removing the column or changing its notes.
    toggleColumn: name => save({ ...board, hidden: board.hidden.includes(name) ? board.hidden.filter(n => n !== name) : [...board.hidden, name] }),
    // What its notes do (hooks/useFolderNotes.js): property keys and values, a card's title, description and removal
    ...notes,
    // The values of the property `key` to choose from, in the board's order (the ones it hasn't placed after, by name)
    valuesOf: key => inOrder(notes.valuesOf(key), board.valueOrder[key]),
    // The values of `key` in this order: the board's cards sort by it, and the lists show it
    reorderValues: (key, values) => save(orderedBoardValues(board, key, values)),
    editValue(key, from, to, color) {
      const error = key === board.group ? columnNameError(data, to, from) : null
      if (error) return error
      const next = from === to ? board : changedBoardValue(board, data, key, from, to)
      return notes.editValue(key, from, to, color, next !== board ? write(next) : undefined)
    },
    removeValue: (key, value) => notes.removeValue(key, value, write(changedBoardValue(board, data, key, value, null))),
    // The keys its notes have, besides the description and the grouping one
    propertyKeys: () => notes.propertyKeys().filter(k => k !== board.group),
    keyError: key => key === board.group ? `The columns are grouped by “${key}”.` : notes.keyError(key),
    // Every key it could group by: its notes' keys (the grouping one too), by name
    groupKeys: () => [...new Set([board.group, ...notes.propertyKeys()])].sort(),
    // Grouped by the property `key` (its own columns, kept from before); the notes that lack it get it, empty
    // Another folder (its own is gone), its notes given the grouping property and a description, empty, as at setup
    setFolder: folder => update(ch => withNoteKeys(write({ ...board, folder })(ch), services.remoteFiles, folder, [board.group, DESCRIPTION], services.remoteText)),
    groupBy: key => update(ch => withNoteKeys(write(groupedBy(board, key))(ch), services.remoteFiles, board.folder, [key], services.remoteText)),
    // The property `from` renamed `to` in every note of the board (and on its cards, and in its settings)
    // (its columns, if it was ever grouped by, follow)
    renameProperty(from, to) {
      if (from !== board.group && to === board.group) return `The columns are grouped by “${to}”.`
      return notes.renameProperty(from, to, write(renamedBoardProperty(board, from, to)))
    },
    // The property `key`, with its value, out of every note of the board (confirmed first), and its columns
    removeProperty(key) {
      const groups = Object.fromEntries(Object.entries(board.groups).filter(([k]) => k !== key))
      notes.removeProperty(key, write(removedSort(renamedValueOrder({ ...board, properties: board.properties.filter(k => k !== key), groups }, key, null), key)))
    },
    // A column named `name`, right away, at the end (an error message, or null)
    addColumn(name) {
      const error = columnNameError(data, name)
      if (!error) save(addedColumn(board, data, name))
      return error
    },
    // A new card starts with the column as its grouping property's value and the board's properties, empty; the board stays open
    newCard: column => services.newNote(board.folder, {
      keys: [board.group, DESCRIPTION, ...board.properties], values: column === LOOSE ? {} : { [board.group]: column }, stay: true,
    }),
    // With its cards' files, or after taking its value out of their grouping property (No status, or a list's next value)
    deleteColumn(column, keepCards) {
      if (keepCards) update(ch => editAll(services, column.cards.map(c => c.path), t => withoutValue(t, board.group, column.name))(write(changedBoardValue(board, data, board.group, column.name, null))(ch)))
      else {
        save(changedBoardValue(board, data, board.group, column.name, null))
        services.removeAll(column.cards.map(c => fileItem(c.path)))
      }
    },
  }
}
