import { describe, it, expect } from 'vitest'
import { followTables } from './tableFollow.js'
import { parseTables, headerKey } from './tables.js'

const table = (names, ...rows) => ({ names, rows })
const tasks = table(['Task', 'Status', 'Due'], ['Passport', 'Done', '1 May'], ['Tickets', 'Todo', ''], ['Socks', 'Todo', '3 May'])
const renamed = (t, from, to) => ({ ...t, names: t.names.map(n => n === from ? to : n) })
const KEY = headerKey(tasks.names)
const settings = parseTables(JSON.stringify({
  tables: { 'a.md': { Status: { type: 'select', options: ['Todo', 'Done'] }, Due: { type: 'text' } }, 'b.md': { Status: { type: 'text' } } },
  sorts: { 'a.md': { [KEY]: { col: 'Status', dir: 'desc' } } },
  counts: { 'a.md': { [KEY]: { Status: { values: ['Done'] }, Due: true } } },
}))
const follow = (before, after, s = settings) => followTables(s, 'a.md', before, after)

describe('followTables', () => {
  it('takes everything along with a renamed column, its values edited too', () => {
    const after = renamed(tasks, 'Status', 'State')
    after.rows = [...after.rows.slice(1), ['Hat', 'Todo', '']]
    const s = follow([tasks], [after])
    const key = headerKey(after.names)
    expect(s.columns).toEqual({ 'a.md': { State: { type: 'select', options: ['Todo', 'Done'] }, Due: { type: 'text' } }, 'b.md': { Status: { type: 'text' } } })
    expect(s.sorts['a.md']).toEqual({ [key]: { col: 'State', dir: 'desc' } })
    expect(s.counts['a.md']).toEqual({ [key]: { State: { values: ['Done'] }, Due: true } })
  })

  it('follows columns renamed to each other\'s old names, and a column emptied keeps its own', () => {
    const s = follow([tasks], [renamed(renamed(tasks, 'Due', 'When'), 'Status', 'Due')])
    expect(s.columns['a.md']).toEqual({ Due: settings.columns['a.md'].Status, When: { type: 'text' } })
    expect(Object.values(s.sorts['a.md'])).toEqual([{ col: 'Due', dir: 'desc' }])
    const emptied = table(tasks.names, ...tasks.rows.map((r, i) => [r[0], '', `${i} June`]))
    expect(follow([tasks], [emptied])).toBe(settings)
  })

  it('keeps the sort and counts when another column is added or removed', () => {
    const wider = table(['New', ...tasks.names], ...tasks.rows.map(r => ['', ...r]))
    const added = follow([tasks], [wider])
    expect(added.sorts['a.md']).toEqual({ [headerKey(wider.names)]: { col: 'Status', dir: 'desc' } })
    expect(added.columns).toEqual(settings.columns)
    const narrower = table(['Task', 'Status'], ...tasks.rows.map(r => r.slice(0, 2)))
    expect(follow([tasks], [narrower]).counts['a.md']).toEqual({ [headerKey(narrower.names)]: { Status: { values: ['Done'] } } })
    expect(follow([wider], [tasks], added)).toEqual(settings)
  })

  it('drops the sort of a removed column, and doesn\'t take a new column for it', () => {
    const after = table(['Task', 'Owner', 'Due'], ...tasks.rows.map(r => [r[0], `P${r[0]}`, r[2]]))
    const s = follow([tasks], [after])
    expect(s.sorts).toEqual({})
    expect(s.counts['a.md']).toEqual({ [headerKey(after.names)]: { Due: true } })
    expect(s.columns).toEqual(settings.columns)
  })

  it('tells tables with the same columns apart by their rows', () => {
    const other = table(tasks.names, ['Milk', 'Late', ''], ['Bread', 'Late', ''])
    const two = { ...settings, counts: { 'a.md': { [KEY]: { Due: true }, [`${KEY} #2`]: { Status: true } } } }
    // The first one's column renamed: the second is now the first with that header
    const first = renamed(tasks, 'Status', 'State')
    const s = follow([tasks, other], [first, other], two)
    expect(s.counts['a.md']).toEqual({ [headerKey(first.names)]: { Due: true }, [KEY]: { Status: true } })
    expect(s.columns['a.md'].Status).toEqual(s.columns['a.md'].State) // the other table still has a Status
    expect(follow([tasks, other], [other], two).counts['a.md']).toEqual({ [KEY]: { Status: true } })
  })

  it('leaves everything when no column changed, and what a removed table had', () => {
    expect(follow([tasks], [{ ...tasks, rows: tasks.rows.slice(1) }])).toBe(settings)
    expect(follow([tasks], [])).toBe(settings)
    expect(follow([null, tasks], [tasks])).toBe(settings)
  })

  it('finds what was saved under a name again when a column gets it back', () => {
    const now = renamed(tasks, 'Status', 'State') // renamed before settings followed
    expect(follow([now], [tasks])).toEqual(settings)
  })

  it('doesn\'t replace the settings of a column that had the new name already', () => {
    const other = table(['Due', 'Note'], ['x', 'y'])
    const s = follow([tasks, other], [renamed(renamed(tasks, 'Due', 'When'), 'Status', 'Due'), other])
    expect(s.columns['a.md'].Due).toEqual({ type: 'text' })
  })
})
