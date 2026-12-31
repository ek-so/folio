import { createContext, useContext } from 'react'
import { TABLES_PATH, parseTables, serializeTables, withColumnType, withColumnOptions, withValueColor, withTableSort, sortOf, withTableCounts, countsOf, movedTables, copiedTables, removedTables } from '../lib/tables.js'
import { followTables } from '../lib/tableFollow.js'
import { noteTables } from '../lib/noteTables.js'
import { useConfigFile } from './useConfigFile.js'

// The types and value colors picked for notes' table columns and the tables' sorts and counted columns (lib/tables.js), from the config
// (hooks/useConfig.js): `of(path)` ({ column: { type, colors, options } }), `sortOf(path, header)` ({ col, dir } or null), `countsOf(path, header)` ({ column: rule }), `canEdit` (read and readable, so it's never overwritten), `key` (changes
// with them), and changes (ch => ch) for `update`: `setType(path, column, type)`, `setOptions(path, column, type, options)`, `setColor(path, column, value, color)`, `setSort(path, header, sort)`, `setCounts(path, header, rules)`, `edited(path, before, after)` (a note's text, before and after an edit: settings follow its renamed columns, lib/tableFollow.js), `moved(from, to, isDir)`, `copied(from, to)` (a file), `removed(path, isDir)`.
export function useTables(config) {
  const { value: tables, key, change } = useConfigFile(config, TABLES_PATH, parseTables, serializeTables)
  return {
    of: path => tables?.columns[path] ?? {},
    sortOf: (path, header) => sortOf(tables, path, header),
    countsOf: (path, header) => countsOf(tables, path, header),
    canEdit: !!tables,
    key,
    setType: (path, column, type) => change(t => withColumnType(t, path, column, type)),
    setOptions: (path, column, type, options) => change(t => withColumnOptions(t, path, column, type, options)),
    setColor: (path, column, value, color) => change(t => withValueColor(t, path, column, value, color)),
    setSort: (path, header, sort) => change(t => withTableSort(t, path, header, sort)),
    setCounts: (path, header, rules) => change(t => withTableCounts(t, path, header, rules)),
    edited: (path, before, after) => change(t => before !== after && [t.columns, t.sorts, t.counts].some(map => map[path])
      ? followTables(t, path, noteTables(before), noteTables(after)) : t),
    moved: (from, to, isDir) => change(t => movedTables(t, from, to, isDir)),
    copied: (from, to) => change(t => copiedTables(t, from, to)),
    removed: (path, isDir) => change(t => removedTables(t, path, isDir)),
  }
}

// What App shares with the note preview: `of(path)`, `sortOf(path, header)`, `countsOf(path, header)`, and `onType(path, column, type)` /
// `onOptions(path, column, type, options)` / `onColor(path, column, value, color)` / `onSort(path, header, sort)` /
// `onCounts(path, header, rules)` / `onEdited(path, before, after)` (undefined while they can't be saved)
export const TablesContext = createContext({ of: () => ({}), sortOf: () => null, countsOf: () => ({}) })
export const useTablesContext = () => useContext(TablesContext)
