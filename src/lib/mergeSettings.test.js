import { describe, it, expect } from 'vitest'
import { mergeFile } from './merge.js'

const merge = (base, local, remote) => {
  const { text, clashed } = mergeFile('.folio/x.json', ...[base, local, remote].map(v => v === undefined ? '' : JSON.stringify(v, null, 2) + '\n'))
  return { data: JSON.parse(text), clashed }
}

describe('mergeSettings', () => {
  it('takes what was added, changed and removed on either side', () => {
    const base = { tables: { 'a.md': { S: { type: 'select', options: ['x', 'y'] } }, 'old.md': { T: { type: 'text' } } } }
    const local = { tables: { 'a.md': { S: { type: 'select', options: ['x', 'mine', 'y'] } } } }
    const remote = { tables: { ...base.tables, 'a.md': { S: { type: 'select', options: ['y', 'theirs'] } } }, sorts: { 'a.md': {} } }
    expect(merge(base, local, remote)).toEqual({ data: { tables: { 'a.md': { S: { type: 'select', options: ['mine', 'y', 'theirs'] } } }, sorts: { 'a.md': {} } }, clashed: false })
    expect(merge(undefined, { paths: ['a'] }, { paths: ['b'] }).data).toEqual({ paths: ['a', 'b'] }) // made on both sides
  })

  it('keeps this device\'s value on a clash, whole where its parts belong together', () => {
    const sort = (col, dir) => ({ sorts: { 'a.md': { h: { col, dir } } } })
    expect(merge(sort('A', 'asc'), sort('B', 'asc'), sort('A', 'desc'))).toEqual({ data: sort('B', 'asc'), clashed: true })
  })

  it('merges views and their widgets by id; one renamed there and removed here stays', () => {
    const view = (id, name, ...widgets) => ({ id, name, widgets: widgets.map(([id, name]) => ({ id, type: 'board', name })) })
    const base = { views: [view('v1', 'One', ['w1', 'W'], ['w2', 'X']), view('v2', 'Two')] }
    const local = { views: [view('v2', 'Two'), view('v1', 'Uno', ['w2', 'X'], ['w3', 'Mine'])] }
    const remote = { views: [view('v1', 'One', ['w1', 'Renamed'], ['w2', 'X']), view('v2', 'Two', ['w4', 'Theirs'])] }
    const { views } = merge(base, local, remote).data
    expect(views.map(v => v.name)).toEqual(['Two', 'Uno'])
    expect(views[0].widgets.map(w => w.id)).toEqual(['w4'])
    expect(views[1].widgets.map(w => w.name).sort()).toEqual(['Mine', 'Renamed', 'X'])
  })

  it('keeps a widget moved to another view here and renamed there on that view alone, renamed', () => {
    const views = (one, two) => ({ views: [{ id: 'v1', widgets: one }, { id: 'v2', widgets: two }] })
    const w = { id: 'w', type: 'board' }, named = { ...w, name: 'New' }
    const once = views([], [named])
    expect(merge(views([w], []), views([], [w]), views([named], [])).data).toEqual(once)
    expect(merge(views([w], []), views([named], []), views([], [w])).data).toEqual(once)
  })

  it('gives way to the side that can be read', () => {
    expect(mergeFile('.folio/x.json', '{}', '{"a": 1', '{"a":2}\n').text).toBe('{"a":2}\n')
  })
})
