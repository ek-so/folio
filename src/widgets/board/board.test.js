import { describe, it, expect } from 'vitest'
import { parseBoard, serializeBoard, newBoard, boardColumns, movedBoard, withStatus, placeCard, moveColumn, cardStatus, groupedBy, looseName, cardProperties, orderedValues, renamedValue, renamedValueOrder, renamedBoardProperty, orderedBoardValues, columnNameError, addedColumn, renamedColumn, removedColumn, renamedSort, removedSort, restoredSort, LOOSE } from './board.js'

const note = status => `---\nstatus: ${status}\n---\n# N\n`
const files = ['T/b.md', 'T/a.md', 'T/old.md', 'T/loose.md', 'T/pic.png', 'T/sub/deep.md', 'T/.gitkeep', 'T/_index.md', 'T/_assets/x.md', 'T/sub/.x.md', 'Other/x.md']
const notes = { 'T/b.md': note('Todo'), 'T/a.md': note('Todo'), 'T/old.md': note('Done'), 'T/loose.md': '# L\n', 'T/sub/deep.md': note('Todo') }

describe('board', () => {
  it('reads its settings, or nothing from bad text', () => {
    expect(parseBoard('nope')).toBeNull()
    expect(parseBoard('{}')).toBeNull()
    const b = { ...newBoard('T'), columns: ['Done'] }
    expect(parseBoard(serializeBoard(b))).toEqual(b)
    expect(parseBoard(serializeBoard({ ...b, properties: ['status', 'project'] })).properties).toEqual(['project'])
  })

  it('reads an older file\'s columns as the status\'s', () => {
    const old = parseBoard(JSON.stringify({ folder: 'T', properties: ['project'], hidden: ['Done'], columns: ['Todo', 'Done'], cards: { Todo: ['a.md'] } }))
    expect(old).toEqual({ ...newBoard('T'), properties: ['project'], hidden: ['Done'], columns: ['Todo', 'Done'], cards: { Todo: ['a.md'] } })
    expect(JSON.parse(serializeBoard(old)).groups).toEqual({ status: { columns: ['Todo', 'Done'], hidden: ['Done'], cards: { Todo: ['a.md'] } } })
  })

  it('groups by another property, keeping each one\'s columns for later', () => {
    const board = { ...newBoard('T'), properties: ['priority', 'project'], columns: ['Todo'], hidden: ['Done'] }
    const byPriority = groupedBy(board, 'priority')
    expect(byPriority).toMatchObject({ group: 'priority', properties: ['project'], columns: [], hidden: [], cards: {} })
    expect(looseName(byPriority)).toBe('No priority')
    const back = parseBoard(serializeBoard(groupedBy({ ...byPriority, columns: ['high'] }, 'status')))
    expect(back).toMatchObject({ group: 'status', columns: ['Todo'], hidden: ['Done'], groups: { priority: { columns: ['high'], hidden: [], cards: {} } } })
    const notes = { 'T/a.md': '---\nstatus: Todo\npriority: high\n---\n' }
    expect(boardColumns(byPriority, ['T/a.md'], notes).columns.map(c => c.name)).toEqual(['high'])
    expect(cardStatus(notes['T/a.md'], 'priority')).toBe('high')
  })

  it('reads a card\'s status: its first value, or none', () => {
    expect(cardStatus(note('Todo'))).toBe('Todo')
    expect(cardStatus('---\nstatus: [a, b]\n---\n')).toBe('a')
    expect(cardStatus('---\nstatus:\n---\n')).toBe(LOOSE)
    expect(cardStatus(undefined)).toBe(LOOSE)
  })

  it('has a column per status of the files in its folder at any depth, the rest in No status', () => {
    const { columns, loose, missing } = boardColumns(newBoard('T'), files, notes)
    expect(columns.map(c => c.name)).toEqual(['Done', 'Todo'])
    expect(columns[0].cards).toEqual([{ key: 'old.md', path: 'T/old.md' }])
    expect(columns[1].cards.map(c => c.key)).toEqual(['a.md', 'b.md', 'sub/deep.md'])
    expect(loose.map(c => c.path)).toEqual(['T/loose.md', 'T/pic.png'])
    expect(missing).toBe(false)
    expect(boardColumns(newBoard('Gone'), files, notes).missing).toBe(true)
  })

  it('keeps saved columns, even empty, then follows the saved order, the rest by name', () => {
    const board = { ...newBoard('T'), columns: ['Todo', 'Empty'], cards: { Todo: ['b.md'] } }
    const { columns } = boardColumns(board, files, notes)
    expect(columns.map(c => c.name)).toEqual(['Todo', 'Empty', 'Done'])
    expect(columns[0].cards.map(c => c.key)).toEqual(['b.md', 'a.md', 'sub/deep.md'])
    expect(columns[1].cards).toEqual([])
  })

  it('keeps its order when things are renamed', () => {
    const board = { ...newBoard('T'), columns: ['Todo'], cards: { Todo: ['b.md', 'a.md', 'sub/deep.md'] } }
    expect(movedBoard(board, 'T', 'Tasks', true).folder).toBe('Tasks')
    expect(movedBoard(board, 'T/a.md', 'T/c.md', false).cards.Todo).toEqual(['b.md', 'c.md', 'sub/deep.md'])
    expect(movedBoard(board, 'T/a.md', 'T/sub/a.md', false).cards.Todo).toEqual(['b.md', 'sub/a.md', 'sub/deep.md'])
    expect(movedBoard(board, 'T/sub', 'T/next', true).cards.Todo).toEqual(['b.md', 'a.md', 'next/deep.md'])
    expect(movedBoard(board, 'T/a.md', 'Other/a.md', false)).toBe(board)
    const other = groupedBy(board, 'priority') // its order by status is kept for later, and follows too
    expect(movedBoard(other, 'T/a.md', 'T/c.md', false).groups.status.cards.Todo).toEqual(['b.md', 'c.md', 'sub/deep.md'])
    expect(movedBoard(board, 'Other/x.md', 'Other/y.md', false)).toBe(board)
  })

  it('moves a card with a list to a column by its first value, keeping the others', () => {
    const tags = value => `---\ntags: ${value}\n---\n`
    expect(withStatus(tags('[a, b, c]'), 'tags', 'z')).toBe(tags('[z, b, c]'))
    expect(withStatus(tags('[a, b, c]'), 'tags', 'c')).toBe(tags('[c, b]'))
    expect(withStatus(tags('[a, b]'), 'tags', LOOSE)).toBe('---\ntags:\n---\n')
    expect(withStatus(note('Todo'), 'status', 'Done')).toBe(note('Done'))
  })

  it('places cards: reordered in their column, or given another column\'s status', () => {
    const board = newBoard('T')
    const data = boardColumns(board, files, notes)
    const same = placeCard(board, data, 'T/b.md', 'Todo', 0)
    expect(same.status).toBeNull()
    expect(same.board.cards.Todo).toEqual(['b.md', 'a.md', 'sub/deep.md'])
    const moved = placeCard(board, data, 'T/old.md', 'Todo', 1)
    expect(moved.status).toBe('Todo')
    expect(moved.board.cards).toEqual({ Todo: ['a.md', 'old.md', 'b.md', 'sub/deep.md'], Done: [] })
    expect(placeCard(board, data, 'T/sub/deep.md', 'Done', 0).board.cards.Done).toEqual(['sub/deep.md', 'old.md'])
    expect(placeCard(board, data, 'T/a.md', LOOSE, 0).status).toBe(LOOSE)
  })

  it('reorders, adds, renames and removes columns', () => {
    const board = { ...newBoard('T'), hidden: ['Todo'], cards: { Todo: ['b.md', 'a.md'] } }
    const data = boardColumns(board, files, notes)
    expect(moveColumn(board, data, 'Todo', 0).columns).toEqual(['Todo', 'Done'])
    expect(columnNameError(data, 'Done')).toMatch(/already/)
    expect(columnNameError(data, ' ')).toMatch(/name/)
    expect(columnNameError(data, 'Done', 'Done')).toBeNull()
    expect(addedColumn(board, data, 'Next').columns).toEqual(['Done', 'Todo', 'Next'])
    const renamed = renamedColumn(board, data, 'Todo', 'Doing')
    expect(renamed.columns).toEqual(['Done', 'Doing'])
    expect(renamed.hidden).toEqual(['Doing'])
    expect(renamed.cards).toEqual({ Doing: ['b.md', 'a.md'] })
    const removed = removedColumn({ ...board, columns: ['Done', 'Todo'] }, 'Todo')
    expect(removed).toEqual({ ...board, columns: ['Done'], hidden: [], cards: {} })
  })

  it('sorts a column by a property, cards without a value last, and keeps the sort in its file', () => {
    const rated = p => `---\nstatus: Todo\n${p ? `priority: ${p}\n` : ''}---\n`
    const n = { 'T/a.md': rated('10'), 'T/b.md': rated(''), 'T/c.md': rated('2') }
    const names = board => boardColumns(board, Object.keys(n), n).columns[0].cards.map(c => c.key)
    const board = { ...newBoard('T'), columns: ['Todo'], cards: { Todo: ['b.md', 'c.md', 'a.md'] } }
    expect(names(board)).toEqual(['b.md', 'c.md', 'a.md'])
    const sorted = { ...board, sort: 'property:priority' }
    expect(names(sorted)).toEqual(['c.md', 'a.md', 'b.md'])
    expect(parseBoard(serializeBoard(sorted)).sort).toBe('property:priority')
    expect(serializeBoard(board)).not.toMatch(/sort/)
    expect(parseBoard('{"folder":"T","sort":"nonsense"}').sort).toBe('manual')
    expect(renamedSort(sorted, 'priority', 'rank').sort).toBe('property:rank')
    expect(removedSort(sorted, 'priority').sort).toBe('manual')
    expect(removedSort(sorted, 'other').sort).toBe('property:priority')
  })

  it('sorts manually, in the order shown, when a card is dropped in its column while sorted by a property', () => {
    const n = { 'T/a.md': '---\nstatus: Todo\npriority: 2\n---\n', 'T/b.md': '---\nstatus: Todo\npriority: 1\n---\n', 'T/c.md': '---\nstatus: Done\npriority: 1\n---\n' }
    const board = { ...newBoard('T'), columns: ['Todo', 'Done'], sort: 'property:priority' }
    const data = boardColumns(board, Object.keys(n), n)
    const moved = placeCard(board, data, 'T/b.md', 'Todo', 1)
    expect(moved).toMatchObject({ sorted: true, status: null, board: { sort: 'manual', cards: { Todo: ['a.md', 'b.md'], Done: ['c.md'] } } })
    expect(restoredSort(moved.board, board)).toMatchObject({ sort: 'property:priority', cards: {} })
    expect(placeCard(board, data, 'T/b.md', 'Done', 0)).toMatchObject({ sorted: false, status: 'Done', board: { sort: 'property:priority' } })
  })
})

describe('cardProperties', () => {
  const base = { ...newBoard('f'), group: 'status', properties: ['project'] }
  it('adds the sorted property', () => expect(cardProperties({ ...base, sort: 'property:priority' })).toEqual(['project', 'priority']))
  it('adds nothing for manual, a chosen or the grouping one', () => {
    expect(cardProperties(base)).toEqual(['project'])
    expect(cardProperties({ ...base, sort: 'property:project' })).toEqual(['project'])
    expect(cardProperties({ ...base, sort: 'property:status' })).toEqual(['project'])
  })
})

describe('value order', () => {
  const note = priority => `---\npriority: ${priority}\n---\n`
  const board = orderedValues({ ...newBoard('f'), sort: 'property:priority' }, 'priority', ['high', 'medium', 'low'])
  const names = data => data.loose.map(c => c.key)
  it('sorts by the saved order, then the other values by name, empty last', () => {
    const notes = { 'f/a.md': note('low'), 'f/b.md': note('zzz'), 'f/c.md': note('high'), 'f/d.md': note(''), 'f/e.md': note('medium') }
    expect(names(boardColumns(board, Object.keys(notes), notes))).toEqual(['c.md', 'e.md', 'a.md', 'b.md', 'd.md'])
  })
  it('keeps the active grouping layout and custom order when its property is renamed', () => {
    const grouped = orderedBoardValues({ ...newBoard('f'), hidden: ['Done'], cards: { Todo: ['a.md'] } }, 'status', ['Done', 'Todo'])
    const renamed = parseBoard(serializeBoard(renamedBoardProperty(grouped, 'status', 'stage')))
    expect(renamed).toMatchObject({
      group: 'stage', columns: ['Done', 'Todo'], hidden: ['Done'], cards: { Todo: ['a.md'] },
      valueOrder: { stage: ['Done', 'Todo'] },
    })
  })

  it('is saved and read back, and left out when empty', () => {
    expect(parseBoard(serializeBoard(board)).valueOrder).toEqual({ priority: ['high', 'medium', 'low'] })
    expect(serializeBoard(orderedValues(board, 'priority', []))).not.toContain('valueOrder')
  })
  it('follows a value renamed or removed and a property renamed or removed', () => {
    expect(renamedValue(board, 'priority', 'medium', 'mid').valueOrder.priority).toEqual(['high', 'mid', 'low'])
    expect(renamedValue(board, 'priority', 'medium', null).valueOrder.priority).toEqual(['high', 'low'])
    expect(renamedValueOrder(board, 'priority', 'urgency').valueOrder).toEqual({ urgency: ['high', 'medium', 'low'] })
    expect(renamedValueOrder(board, 'priority', null).valueOrder).toEqual({})
  })
})
