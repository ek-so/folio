import { properties, valueActions } from './frontmatter.js'
import { renameNoteProperty, notePropertyRenameError } from './reminders.js'
import { inOrder } from './propertySort.js'

export function notePropertyActions({ notes, path, text, scope, edit, tagColors, locked, isLocked }) {
  const paths = [...new Set([path, ...Object.keys(notes).filter(scope.includes)])]
  const texts = paths.map(p => p === path ? text : notes[p])
  const values = valueActions(texts, (transform, first) => edit(paths, transform, first), tagColors.set)
  return {
    options: key => inOrder([...new Set([...(scope.availableValues?.[key] ?? []), ...values.options(key)])], scope.valueOrder?.[key]),
    valueCount: values.count,
    scopeName: scope.name,
    chosen: tagColors.colors,
    canColor: tagColors.canEdit,
    fixedKeys: scope.locked,
    badges: scope.badges,
    hiddenValues: scope.hidden,
    onReorderValues: locked ? undefined : scope.reorderValues,
    onRemoveValue: locked ? undefined : (key, value) => values.removeValue(key, value, scope.valueSettings?.(key, value, null)),
    onEditValue: locked ? undefined : (key, from, to, color) => {
      const error = scope.valueError?.(key, from, to)
      if (!error) values.editValue(key, from, to, color, from === to ? undefined : scope.valueSettings?.(key, from, to))
      return error
    },
    onRenameProperty: locked ? undefined : (from, to) => {
      const error = scope.renameError?.(from, to) ?? notePropertyRenameError(texts, from, to)
      if (error) return error
      if (paths.some(p => isLocked?.(p) && Object.hasOwn(properties(notes[p]), from))) return 'Unlock notes with this property before renaming it.'
      edit(paths, value => renameNoteProperty(value, from, to), scope.renameSettings?.(from, to))
      return null
    },
  }
}
