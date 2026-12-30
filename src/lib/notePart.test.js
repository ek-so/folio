import { expect, it } from 'vitest'
import { notePart, partOffset, partText, withPartText } from './notePart.js'
import { tableCell } from './tables.js'

const cellPart = (content, row, col) => notePart(content, { ...tableCell(content, row, col), cell: { table: 0, row, col } })

it('writes only the part, and lets go of it when the note around it changed', () => {
  const part = notePart('above\nPART\nbelow', { start: 6, end: 10 })
  expect(partText(part, 'above\nPART\nbelow')).toBe('PART')
  const next = withPartText(part, 'new')
  expect(next).toBe('above\nnew\nbelow')
  expect(partText(part, next)).toBe('new')
  expect(partText(part, 'changed\nnew\nbelow')).toBe(null)
})

it('edits a cell with its pipes as typed, also one its row lacks', () => {
  const note = '| A | B |\n|---|---|\n|x \\| y|\n'
  const part = cellPart(note, 0, 0)
  expect(partText(part, note)).toBe('x | y')
  expect(partOffset(part, note, note.indexOf('y'))).toBe(4)
  const next = withPartText(part, 'x | z ')
  expect(next).toBe('| A | B |\n|---|---|\n| x \\| z  |\n')
  expect(partText(part, next)).toBe('x | z ') // the space being typed stays
  expect(partText(cellPart(note, 0, 1), note)).toBe('')
  expect(withPartText(cellPart(note, 0, 1), 'new')).toBe('| A | B |\n|---|---|\n|x \\| y| new |\n')
})
