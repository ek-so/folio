// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import * as Tooltip from '@radix-ui/react-tooltip'
import MarkdownPreview from './MarkdownPreview.jsx'

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const table = (name, ...rows) => `| ${name} | Ok |\n| --- | --- |\n${rows.map(([a, ok]) => `| ${a} | ${ok} |`).join('\n')}`
const show = content => <Tooltip.Provider><MarkdownPreview content={content} path="a.md" files={{}} onChange={() => {}} /></Tooltip.Provider>
const hidden = text => screen.getByText(text).closest('tr').hidden

it('keeps a filter on its own table when one above it goes', () => {
  const [one, two, three] = [table('One', ['a', 'x'], ['b', 'no']), table('Two', ['c', 'x'], ['d', 'no']), table('Three', ['e', 'x'], ['f', 'no'])]
  const { rerender } = render(show([one, two, three].join('\n\n')))
  fireEvent.click(screen.getAllByRole('button', { name: /^Ok: Checkbox/ })[1])
  fireEvent.click(screen.getByRole('radio', { name: 'Checked' }))
  expect([hidden('b'), hidden('d'), hidden('f')]).toEqual([false, true, false])
  rerender(show([two, three].join('\n\n')))
  expect([hidden('d'), hidden('f')]).toEqual([true, false])
  rerender(show(three))
  expect(hidden('f')).toBe(false)
})

it('shows the rows left when a table loses its last one', () => {
  const { rerender } = render(show(table('One', ['a', 'x'], ['b', 'no'])))
  rerender(show(table('One', ['a', 'x'])))
  expect(screen.getByText('a')).toBeTruthy()
  expect(screen.queryByText('b')).toBeNull()
})
