import { describe, it, expect } from 'vitest'
import { detectType, parseNumber, sortedRows, cellPasses, tableRows, withCells, tableCell, escapeCell, unescapeCell, HEAD, checkboxText, parseTables, serializeTables, withColumnType, withValueColor, columnValues, movedInOrder, reorderTableRows, reorderTableColumns, withoutRow, withNewRow, withNewColumn, undoneOrder, withTableSort, withColumnOptions, copiedTables, sortOf, withTableCounts, countsOf, columnCount, countsWithValue, movedTables, removedTables, headerKey, tableKeys } from './tables.js'

const cells = texts => texts.map(text => ({ text, link: false }))

describe('tables', () => {
  it('tells a column\'s type from its cells', () => {
    expect(detectType(cells(['Done', 'Todo', 'Done']))).toBe('select')
    expect(detectType(cells(['work, urgent', 'home', 'work']))).toBe('multi')
    expect(detectType(cells(['12', '1,200.50', '3%', '']))).toBe('number')
    expect(detectType(cells(['17 Oct 2026', '2026-10-18', '']))).toBe('date')
    expect(detectType(cells(['x', '', 'x']))).toBe('checkbox')
    expect(detectType(cells(['yes', 'no']))).toBe('checkbox')
    expect(detectType(cells(['Call the bank', 'Buy milk', 'Write report']))).toBe('text')
    expect(detectType([{ text: 'Site', link: true }, { text: 'Other', link: true }])).toBe('link')
    expect(detectType(cells(['', '']))).toBe('text')
  })

  it('reads numbers as written', () => {
    expect(parseNumber('1,234.5')).toBe(1234.5)
    expect(parseNumber('3,5')).toBe(3.5)
    expect(parseNumber('$40')).toBe(40)
    expect(parseNumber('-2')).toBe(-2)
    expect(parseNumber('12 apples')).toBe(null)
  })

  it('sorts rows by a column, empty ones last', () => {
    expect(sortedRows('number', ['10', '', '9', '100'], 'asc')).toEqual([2, 0, 3, 1])
    expect(sortedRows('number', ['10', '', '9', '100'], 'desc')).toEqual([3, 0, 2, 1])
    expect(sortedRows('text', ['b', 'A', 'c'], 'asc')).toEqual([1, 0, 2])
    expect(sortedRows('date', ['18 Oct 2026', '17 Oct 2026'], 'asc')).toEqual([1, 0])
    expect(sortedRows('checkbox', ['x', '', 'x'], 'asc')).toEqual([1, 0, 2])
  })

  it('filters cells by their type', () => {
    expect(cellPasses('select', 'Done', { values: ['Done'] })).toBe(true)
    expect(cellPasses('select', 'Todo', { values: ['Done'] })).toBe(false)
    expect(cellPasses('multi', 'work, home', { values: ['home'] })).toBe(true)
    expect(cellPasses('number', '5', { min: 1, max: 5 })).toBe(true)
    expect(cellPasses('number', '', { min: 1 })).toBe(false)
    expect(cellPasses('date', '17 Oct 2026, 10:00', { from: { year: 2026, month: 10, day: 17 } })).toBe(true)
    expect(cellPasses('date', '16 Oct 2026', { from: { year: 2026, month: 10, day: 17 } })).toBe(false)
    expect(cellPasses('checkbox', '', 'open')).toBe(true)
    expect(cellPasses('checkbox', 'x', 'open')).toBe(false)
  })

  it('writes cells back into the table\'s markdown', () => {
    const raw = '| A | B |\n|---|---|\n| 1 | x |\n| a\\|b | 2\n| 3 |\n'
    expect(tableRows(raw).map(r => r.cells.length)).toEqual([2, 2, 1])
    expect(withCells(raw, [{ row: 0, col: 1, text: 'a|b' }, { row: 2, col: 1, text: 'new' }, { row: 1, col: 0, text: 'z' }]))
      .toBe('| A | B |\n|---|---|\n| 1 | a\\|b |\n| z | 2\n| 3 | new |\n')
    // As on GitHub, a pipe in `code` splits cells too, so the columns line up with the preview's
    expect(withCells('| a | b | c |\n|---|---|---|\n| `p|q` | r |\n', [{ row: 0, col: 1, text: 'X' }])).toBe('| a | b | c |\n|---|---|---|\n| `p| X | r |\n')
    expect(tableRows('> | A |\n> |---|\n')).toBe(null)
  })

  it('finds one cell in the table\'s markdown, and what stands around it once written', () => {
    const raw = 'A | B\n---|---\n|  one two |x|\n| 3 |\n'
    const cell = (row, col) => {
      const c = tableCell(raw, row, col)
      return [raw.slice(c.start, c.end), c.before + '*' + c.after]
    }
    expect(cell(0, 0)).toEqual(['one two', 'A | B\n---|---\n| * |x|\n| 3 |\n'])
    expect(cell(1, 1)).toEqual(['', 'A | B\n---|---\n|  one two |x|\n| 3 | * |\n']) // a short row
    expect(cell(HEAD, 0)).toEqual(['A', '| * | B\n---|---\n|  one two |x|\n| 3 |\n']) // its outer pipes, so it can be emptied
    expect(cell(HEAD, 1)).toEqual(['B', 'A | * |\n---|---\n|  one two |x|\n| 3 |\n'])
    expect(tableCell(raw, 2, 0)).toBe(null)
  })

  it('escapes the pipes typed in a cell, once', () => {
    expect(escapeCell('a|b\nc')).toBe('a\\|b c')
    expect(escapeCell('a\\|b')).toBe('a\\|b')
    expect(unescapeCell(escapeCell('a|b \\* c'))).toBe('a|b \\* c')
  })

  it('ticks a checkbox in the column\'s own words', () => {
    expect(checkboxText(['yes', 'no'], false)).toBe('no')
    expect(checkboxText(['✓', ''], true)).toBe('✓')
    expect(checkboxText(['', ''], true)).toBe('x')
  })

  it('lists a column\'s values', () => {
    expect(columnValues('multi', ['b, a', 'a', ''])).toEqual(['a', 'b'])
  })

  it('offers and sorts by a column\'s own values, in their order', () => {
    const options = ['High', 'Medium', 'Low']
    expect(columnValues('select', ['', ''], options)).toEqual(options)
    expect(columnValues('select', ['Urgent', 'Low', 'Later'], options)).toEqual([...options, 'Later', 'Urgent'])
    expect(sortedRows('select', ['Low', '', 'Urgent', 'High', 'Medium'], 'asc', options)).toEqual([3, 4, 0, 2, 1])
    expect(sortedRows('select', ['Low', '', 'High', 'Medium'], 'desc', options)).toEqual([0, 3, 2, 1])
    expect(sortedRows('multi', ['Low, High', 'Medium', 'High'], 'asc', options)).toEqual([2, 0, 1])
  })

  it('keeps a column\'s values with its type, and gives a copied note the same settings', () => {
    const t = withColumnOptions(parseTables(undefined), 'a.md', 'P', 'select', ['High', 'Low'])
    const read = parseTables(serializeTables(withTableSort(t, 'a.md', 'P', { col: 'P', dir: 'asc' })))
    expect(read.columns['a.md']).toEqual({ P: { type: 'select', options: ['High', 'Low'] } })
    expect(withColumnOptions(read, 'a.md', 'P', 'select', []).columns['a.md']).toEqual({ P: { type: 'select' } })
    const copy = copiedTables(read, 'a.md', 'b.md')
    expect([copy.columns['b.md'], copy.sorts['b.md']]).toEqual([read.columns['a.md'], read.sorts['a.md']])
    expect(copiedTables(read, 'c.md', 'd.md')).toEqual(read)
  })

  it('keeps picked types and colors per note and column', () => {
    const empty = parseTables(undefined)
    let t = withColumnType(empty, 'a.md', 'Status', 'select')
    t = withValueColor(t, 'a.md', 'Status', 'Done', 3)
    t = withValueColor(t, 'a.md', 'Status', 'Finished', 3)
    expect(parseTables(serializeTables(t)).columns).toEqual({ 'a.md': { Status: { type: 'select', colors: { Done: 3, Finished: 3 } } } })
    expect(withColumnType(withColumnType(empty, 'a.md', 'S', 'date'), 'a.md', 'S', null)).toEqual(empty)
    expect(parseTables('nope')).toBe(null)
    expect(empty).toEqual({ columns: {}, sorts: {}, counts: {} })
  })

  it('keeps a table\'s sort per note and header row, Manual left out', () => {
    const header = headerKey(['Task', 'Due'])
    const t = withTableSort(parseTables(undefined), 'a.md', header, { col: 'Due', dir: 'desc' })
    const read = parseTables(serializeTables(t))
    expect(sortOf(read, 'a.md', header)).toEqual({ col: 'Due', dir: 'desc' })
    expect(sortOf(read, 'a.md', headerKey(['Task']))).toBe(null)
    expect(withTableSort(read, 'a.md', header, null)).toEqual(parseTables(undefined))
    expect(parseTables('{"tables":{},"sorts":{"a.md":{"X":{"col":"X","dir":"up"}}}}').sorts).toEqual({})
  })
})

describe('counts', () => {
  it('counts checked checkboxes, and filled-in cells of any other type, out of all rows', () => {
    expect(columnCount('checkbox', ['x', '', 'no', 'yes'])).toEqual({ done: 2, total: 4 })
    expect(columnCount('select', ['Done', ' ', 'Todo'])).toEqual({ done: 2, total: 3 })
    expect(columnCount('number', ['0', ''])).toEqual({ done: 1, total: 2 })
    expect(columnCount('text', [])).toEqual({ done: 0, total: 0 })
  })
  it('counts only what its rule says, as long as it is for the column\'s type', () => {
    const done = { values: ['Done'] }
    expect(columnCount('select', ['Done', '', 'Todo'], done)).toEqual({ done: 1, total: 3 })
    expect(columnCount('multi', ['Done, Late', 'Late', ''], done).done).toBe(1)
    expect(columnCount('checkbox', ['x', '', ''], 'open').done).toBe(2)
    expect(columnCount('number', ['5', '20', ''], { min: '10' }).done).toBe(1)
    expect(columnCount('number', ['5', '20', ''], { min: '' }).done).toBe(2)
    expect(columnCount('checkbox', ['x', '', ''], done).done).toBe(1)
    expect(columnCount('text', ['a', ''], done).done).toBe(1)
  })
  it('follows a value renamed or removed', () => {
    const rules = { S: { values: ['Done', 'Late'] }, T: true }
    expect(countsWithValue(rules, 'S', 'Done', 'Finished')).toEqual({ S: { values: ['Finished', 'Late'] }, T: true })
    expect(countsWithValue(rules, 'S', 'Done', 'Late')).toEqual({ S: { values: ['Late'] }, T: true })
    expect(countsWithValue({ S: { values: ['Done'] }, T: true }, 'S', 'Done', null)).toEqual({ T: true })
    expect(countsWithValue(rules, 'T', 'Done', null)).toBe(rules)
  })
  it('keeps a table\'s counted columns with its note, none left out', () => {
    const empty = parseTables(undefined)
    const rules = { Done: true, Task: { values: ['A'] } }
    const t = parseTables(serializeTables(withTableCounts(empty, 'a.md', 'Done | Task', rules)))
    expect(countsOf(t, 'a.md', 'Done | Task')).toEqual(rules)
    expect(countsOf(t, 'a.md', 'Task')).toEqual({})
    expect(countsOf(movedTables(t, 'a.md', 'b.md'), 'b.md', 'Done | Task')).toEqual(rules)
    expect(countsOf(copiedTables(t, 'a.md', 'b.md'), 'b.md', 'Done | Task')).toEqual(rules)
    expect(removedTables(t, 'a.md')).toEqual(empty)
    expect(withTableCounts(t, 'a.md', 'Done | Task', {})).toEqual(empty)
    expect(parseTables('{"tables":{},"counts":{"a.md":{"X":"X","Y":[1]},"b.md":3}}').counts).toEqual({})
    expect(parseTables('{"tables":{},"counts":{"a.md":{"X":["X"],"Y":{"Y":{"min":"a"}}}}}').counts).toEqual({ 'a.md': { X: { X: true }, Y: { Y: true } } })
  })
})

describe('reordering rows', () => {
  const raw = '| A | B |\n|---|---|\n| 1 | x |\n| 2 | y |\n| 3 | z |\n'
  it('moves a row next to another in the order shown', () => {
    expect(movedInOrder([0, 1, 2], 2, 0, false)).toEqual([2, 0, 1])
    expect(movedInOrder([2, 1, 0], 2, 0, true)).toEqual([1, 0, 2])
    expect(movedInOrder([0, 1, 2], 1, 1, true)).toEqual([0, 1, 2])
  })
  it('writes the rows in an order, never above the header, and puts them back', () => {
    const moved = reorderTableRows(raw, [2, 0, 1])
    expect(moved).toBe('| A | B |\n|---|---|\n| 3 | z |\n| 1 | x |\n| 2 | y |\n')
    expect(reorderTableRows(moved, undoneOrder([2, 0, 1]))).toBe(raw)
    expect(reorderTableRows(raw, [0, 1])).toBe(raw)
    expect(reorderTableRows('not a table', [0])).toBe('not a table')
  })
})

describe('reordering columns', () => {
  it('moves the cells of every line, the alignment with them, and puts them back', () => {
    const raw = '| A | B | C |\n|:--|---|--:|\n| 1 | x \\| y | 3 |\n'
    const moved = reorderTableColumns(raw, [2, 0, 1])
    expect(moved).toBe('| C | A | B |\n|--:|:--|---|\n| 3 | 1 | x \\| y |\n')
    expect(reorderTableColumns(moved, undoneOrder([2, 0, 1]))).toBe(raw)
    expect(reorderTableColumns(raw, [0, 1])).toBe(raw)
    expect(reorderTableColumns('not a table', [0])).toBe('not a table')
  })
  it('keeps every cell in its column in rows too short, too long or without outer pipes', () => {
    expect(reorderTableColumns('A | B\n--- | ---\n1 |\n| 2 |\n| 3 | y | z |', [1, 0]))
      .toBe('| B | A |\n| --- | --- |\n|  | 1 |\n|  | 2 |\n| y | 3 | z |')
  })
})

describe('tableKeys', () => {
  it('stay the same when columns are reordered, also ones saved in the header\'s order', () => {
    expect(tableKeys([['Task', 'Due']])).toEqual(tableKeys([['Due', 'Task']]))
    const saved = parseTables('{"sorts":{"a.md":{"Task | Due #2":{"col":"Due","dir":"asc"}}}}')
    expect(sortOf(saved, 'a.md', 'Due | Task #2')).toEqual({ col: 'Due', dir: 'asc' })
  })
  it('tells tables with the same header apart, and names never run together', () => {
    expect(tableKeys([['Title', 'Author'], null, ['Title', 'Author'], ['A']])).toEqual(['Author | Title', null, 'Author | Title #2', 'A'])
    expect(tableKeys([['a | b'], ['a', 'b']])).toEqual(['a \\| b', 'a | b'])
  })
})

describe('withoutRow', () => {
  const raw = '| a | b |\n| - | - |\n| 1 | 2 |\n| 3 | 4 |\n| 5 | 6 |'
  it('takes out a row with its line break, first, middle or last', () => {
    expect(withoutRow(raw, 0)).toBe('| a | b |\n| - | - |\n| 3 | 4 |\n| 5 | 6 |')
    expect(withoutRow(raw, 1)).toBe('| a | b |\n| - | - |\n| 1 | 2 |\n| 5 | 6 |')
    expect(withoutRow(raw, 2)).toBe('| a | b |\n| - | - |\n| 1 | 2 |\n| 3 | 4 |')
    expect(withoutRow(`${raw}\n\n`, 2)).toBe('| a | b |\n| - | - |\n| 1 | 2 |\n| 3 | 4 |\n\n')
  })
  it('leaves the header when the last row goes, and changes nothing for a row that is not there', () => {
    expect(withoutRow('| a |\n| - |\n| 1 |', 0)).toBe('| a |\n| - |')
    expect(withoutRow(raw, 9)).toBe(raw)
  })
})

describe('new rows and columns', () => {
  it('adds an empty row at the bottom, also under a header alone', () => {
    expect(withNewRow('| a | b |\n| - | - |\n| 1 | 2 |\n\n')).toBe('| a | b |\n| - | - |\n| 1 | 2 |\n|  |  |\n\n')
    expect(withNewRow('| a |\r\n| - |')).toBe('| a |\r\n| - |\r\n|  |')
    expect(withNewRow('not a table')).toBe('not a table')
  })
  it('adds an empty column on the right, in line for rows too short, too long or without outer pipes', () => {
    expect(withNewColumn('| a | b |\n|---|--:|\n| 1 | 2 |\n')).toBe('| a | b |  |\n|---|--:|---|\n| 1 | 2 |  |\n')
    expect(withNewColumn('a | b\n--- | ---\n| 1 |\n| 1 | 2 | 3 |')).toBe('| a | b |  |\n| --- | --- | --- |\n| 1 |  |  |\n| 1 | 2 |  | 3 |')
    expect(withNewColumn('not a table')).toBe('not a table')
  })
})
