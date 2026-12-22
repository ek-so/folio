// @vitest-environment jsdom
import { expect, test } from 'vitest'
import { noteTables } from './noteTables.js'

test('reads a note\'s tables as its preview shows them', () => {
  const text = 'Hi\n\n| **Task** | [Site](https://a.b) |\n|---|---|\n| Buy `milk` | x |\n| one |\n\n| Empty |\n|---|\n\n> | Q |\n> |---|\n> | 1 |\n'
  expect(noteTables(text)).toEqual([
    { names: ['Task', 'Site'], rows: [['Buy milk', 'x'], ['one', '']] },
    null,
    { names: ['Q'], rows: [['1']] },
  ])
  expect(noteTables('| A | B |\n|---|\n| 1 | 2 |')).toEqual([]) // half typed: not a table
})
