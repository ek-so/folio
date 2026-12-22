// A note's table settings (lib/tables.js) are kept by its tables' and columns' names, as nothing about them is written in
// the note. When its text is edited here they follow what was renamed: the tables before and after the edit are matched
// by their columns, and columns by their names and cells.

import { tableKeys } from './tables.js'

const ALIKE = 0.5 // the share of cells a renamed column keeps, and of columns a changed table keeps
const SAME_NAME = 0.6 // what a name found in both adds to that share

// The share of filled-in cells two columns have in common, wherever their rows went; two empty columns are barely alike
function overlap(a, b) {
  const [x, y] = [a, b].map(texts => texts.filter(t => t.trim()))
  if (!x.length && !y.length) return ALIKE
  const left = {}
  for (const t of x) left[t] = (left[t] ?? 0) + 1
  return y.filter(t => left[t] > 0 && left[t]--).length / Math.max(x.length, y.length)
}

// Pairs of `as` and `bs` (indexes), best `score(i, j)` first (null: never), each used once; of equal ones the closest in place
function matched(as, bs, score) {
  const all = as.flatMap(i => bs.map(j => ({ i, j, s: score(i, j) }))).filter(p => p.s !== null)
  all.sort((p, q) => q.s - p.s || Math.abs(p.i - p.j) - Math.abs(q.i - q.j) || p.i - q.i || p.j - q.j)
  const [seenA, seenB] = [new Set(), new Set()]
  return all.filter(({ i, j }) => !seenA.has(i) && !seenB.has(j) && seenA.add(i) && seenB.add(j))
}

const indexes = list => list.map((_, i) => i)
const column = (table, c) => table.rows.map(r => r[c] ?? '')

// The columns of a table before (`a`) and after (`b`) that are the same one: [{ i, j, s }]: with the same name or mostly the
// same cells. The cells tell more than the name: with "Status" renamed "Due" and "Due" renamed "When", neither is lost
const sameColumns = (a, b) => matched(indexes(a.names), indexes(b.names), (i, j) => {
  const alike = overlap(column(a, i), column(b, j))
  return a.names[i] === b.names[j] ? alike + SAME_NAME : alike >= ALIKE ? alike : null
})

// `settings` ({ columns, sorts, counts }) after the note at `path` was edited: `before` and `after` are its tables
// ({ names, rows: each body row's cells' text }, null for one left out; lib/noteTables.js). A renamed column keeps its type,
// colors and values, and its table's sort and counts; a column taken out leaves the sort and counts, the others stay.
// What a table or column taken out had stays saved under its name, for when it comes back
export function followTables(settings, path, before, after) {
  const same = (i, j) => {
    if (!before[i] || !after[j]) return null
    const columns = sameColumns(before[i], after[j])
    if (columns.length < ALIKE * Math.min(before[i].names.length, after[j].names.length)) return null
    return columns.reduce((sum, p) => sum + p.s, 0)
  }
  const [oldKeys, newKeys] = [before, after].map(tables => tableKeys(tables.map(t => t?.names)))
  const pairs = matched(indexes(before), indexes(after), same).map(({ i, j }) => ({
    from: oldKeys[i], to: newKeys[j],
    renames: sameColumns(before[i], after[j]).map(p => [before[i].names[p.i], after[j].names[p.j]]),
  }))
  if (pairs.every(({ from, to }) => from === to)) return settings

  // Each table's setting (`kind`: 'sorts' or 'counts') under its new key, its columns renamed by `edit(value, names)`
  const tableSettings = (kind, edit) => {
    const old = settings[kind][path]
    if (!old) return settings[kind]
    const taken = new Set(pairs.flatMap(({ from, to }) => oldKeys.includes(to) ? [from, to] : [from])) // else what's at `to` is this table's from before, back
    const kept = Object.entries(old).filter(([key]) => !taken.has(key))
    const followed = pairs.flatMap(({ from, to, renames }) => {
      const value = old[from] && edit(old[from], new Map(renames))
      return value ? [[to, value]] : []
    })
    return withPath(settings[kind], path, Object.fromEntries([...kept, ...followed]))
  }
  return {
    columns: columnSettings(settings.columns, path, pairs.flatMap(p => p.renames)),
    sorts: tableSettings('sorts', (sort, names) => names.has(sort.col) && { ...sort, col: names.get(sort.col) }),
    counts: tableSettings('counts', (rules, names) => {
      const left = Object.entries(rules).filter(([name]) => names.has(name)).map(([name, rule]) => [names.get(name), rule])
      return left.length > 0 && Object.fromEntries(left)
    }),
  }
}

// Columns' own settings, shared by every table of the note with a column of that name: a renamed one's go to its new
// name, unless a column had that name already, and stay at the old one too while another table still has it
function columnSettings(map, path, renames) {
  const old = map[path]
  if (!old) return map
  const stays = new Set(renames.filter(([a, b]) => a === b).map(([a]) => a))
  const moves = renames.filter(([a, b]) => a !== b && old[a] && !stays.has(b))
  const gone = new Set(moves.map(([a]) => a).filter(a => !stays.has(a)))
  return withPath(map, path, Object.fromEntries([
    ...Object.entries(old).filter(([name]) => !gone.has(name)),
    ...moves.map(([a, b]) => [b, old[a]]),
  ]))
}

function withPath(map, path, value) {
  const out = { ...map, [path]: value }
  if (!Object.keys(value).length) delete out[path]
  return out
}
