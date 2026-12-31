// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, onTestFinished, vi } from 'vitest'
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

it('shows properties written under the title there, keeping them in place as they change', () => {
  const rects = Range.prototype.getClientRects
  Range.prototype.getClientRects = () => [] // jsdom has none
  onTestFinished(() => { Range.prototype.getClientRects = rects })
  const note = status => <Tooltip.Provider><MarkdownPreview content={`# T\n\n---\nstatus: ${status}\n---\n\nBody\n`} path="a.md" files={{}} onChange={() => {}}><p>Props</p></MarkdownPreview></Tooltip.Provider>
  const { rerender } = render(note('a'))
  const props = screen.getByText('Props')
  const follows = (a, b) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
  expect([follows(screen.getByText('T'), props), follows(props, screen.getByText('Body'))]).toEqual([true, true])
  rerender(note('longer'))
  expect(screen.getByText('Props')).toBe(props) // the same element: what's open from it stays open
  expect([follows(screen.getByText('T'), props), follows(props, screen.getByText('Body'))]).toEqual([true, true])
})
