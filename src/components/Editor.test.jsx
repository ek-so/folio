// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import * as Tooltip from '@radix-ui/react-tooltip'
import { expect, test, vi } from 'vitest'
import Editor from './Editor.jsx'
import { ItemActionsContext } from './ItemMenu.jsx'

test('edits an accordion in place and saves only its changed text', async () => {
  const note = [
    'Text above.',
    '<details open>\n<summary>First accordion</summary>\n\nEdit this paragraph.\n\n</details>',
    'Text below.',
    '<details open>\n<summary>Second accordion</summary>\n\nOther accordion body.\n\n</details>',
  ].join('\n\n')
  const onEdit = vi.fn()
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  vi.stubGlobal('ResizeObserver', class {
    observe() {}
    disconnect() {}
  })
  const range = document.createRange.bind(document)
  const createRange = vi.spyOn(document, 'createRange').mockImplementation(() => Object.assign(range(), { getClientRects: () => [] }))
  const { unmount } = render(
    <Tooltip.Provider>
      <ItemActionsContext.Provider value={{ isLocked: () => false }}>
        <Editor path="test.md" entry={{ sha: null }} files={{}} edited={note} onEdit={onEdit} />
      </ItemActionsContext.Provider>
    </Tooltip.Provider>,
  )

  try {
    const paragraph = await screen.findByText('Edit this paragraph.')
    fireEvent.click(paragraph)
    fireEvent.click(paragraph)

    const editor = screen.getByRole('textbox', { name: 'Edit accordion' })
    expect(document.activeElement).toBe(editor)
    expect(editor.value).toBe(note.split('\n\nText below.')[0].slice('Text above.\n\n'.length))
    expect(editor.closest('[data-src]').nextElementSibling).toBe(screen.getByText('Text below.').closest('[data-src]'))
    expect(screen.getByText('Text above.').closest('.editor-preview')).toBe(editor.closest('.editor-preview'))
    expect(screen.getByText('Other accordion body.').closest('details').open).toBe(true)

    fireEvent.change(editor, { target: { value: editor.value.replace('Edit this paragraph.', 'Updated paragraph.') } })
    expect(document.activeElement).toBe(editor)
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))

    expect(screen.queryByRole('textbox', { name: 'Edit accordion' })).toBeNull()
    expect(screen.getByText('Updated paragraph.').closest('details').open).toBe(true)
    await waitFor(() => expect(onEdit).toHaveBeenLastCalledWith(note.replace('Edit this paragraph.', 'Updated paragraph.'), ''))
  } finally {
    unmount()
    createRange.mockRestore()
    vi.unstubAllGlobals()
  }
})

test('edits one table cell in place, and only it', async () => {
  const note = 'Text above.\n\n| Name | Note |\n| --- | --- |\n| One | first one |\n| Two | second one |\n\nText below.'
  const onEdit = vi.fn()
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }))
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  const range = document.createRange.bind(document)
  const createRange = vi.spyOn(document, 'createRange').mockImplementation(() => Object.assign(range(), { getClientRects: () => [] }))
  const { unmount } = render(
    <Tooltip.Provider>
      <ItemActionsContext.Provider value={{ isLocked: () => false }}>
        <Editor path="test.md" entry={{ sha: null }} files={{}} edited={note} onEdit={onEdit} />
      </ItemActionsContext.Provider>
    </Tooltip.Provider>,
  )
  const doubleTap = el => { fireEvent.click(el); fireEvent.click(el) }

  try {
    doubleTap(await screen.findByText('second one'))
    const editor = screen.getByRole('textbox', { name: 'Edit cell' })
    expect(document.activeElement).toBe(editor)
    expect(editor.value).toBe('second one')
    expect(editor.closest('td').cellIndex).toBe(1)
    expect(screen.getByText('first one').closest('table')).toBe(editor.closest('table'))

    fireEvent.change(editor, { target: { value: 'a | b' } })
    expect(editor.value).toBe('a | b')
    fireEvent.keyDown(editor, { key: 'Enter' })
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(screen.getByText('a | b').closest('td').cellIndex).toBe(1)
    await waitFor(() => expect(onEdit).toHaveBeenLastCalledWith(note.replace('second one', 'a \\| b'), ''))

    // Opened and closed without typing: the cell is as it was
    onEdit.mockClear()
    doubleTap(screen.getByText('first one'))
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Edit cell' }), { key: 'Escape' })
    expect(screen.getByText('first one').closest('td').children.length).toBe(0)
    expect(onEdit).not.toHaveBeenCalled()

    // The pencil still opens the whole note
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }))
    expect(screen.getByRole('textbox').value).toBe(note.replace('second one', 'a \\| b'))
  } finally {
    unmount()
    createRange.mockRestore()
    vi.unstubAllGlobals()
  }
})

test('keeps the focus in a cell while its typing is saved', async () => {
  const note = '| Name | Note |\n| --- | --- |\n| One | first one |\n| Two | second one |'
  const onBlur = vi.fn()
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} })) // a touch screen: losing the focus ends editing
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  const range = document.createRange.bind(document)
  const createRange = vi.spyOn(document, 'createRange').mockImplementation(() => Object.assign(range(), { getClientRects: () => [] }))
  const page = (files, edited) => (
    <Tooltip.Provider>
      <ItemActionsContext.Provider value={{ isLocked: () => false }}>
        <Editor path="test.md" entry={{ sha: null }} files={files} edited={edited} onEdit={() => {}} />
      </ItemActionsContext.Provider>
    </Tooltip.Provider>
  )
  const { rerender, unmount } = render(page({}, note))
  try {
    const cell = await screen.findByText('first one')
    fireEvent.click(cell)
    fireEvent.click(cell)
    const editor = screen.getByRole('textbox', { name: 'Edit cell' })
    editor.addEventListener('blur', onBlur)
    fireEvent.change(editor, { target: { value: 'typed' } })
    rerender(page({ 'test.md': { sha: 'saved' } }, note.replace('first one', 'typed'))) // the save: the repo's files are listed anew
    expect(onBlur).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(editor)
    expect(editor.value).toBe('typed')
  } finally {
    unmount()
    createRange.mockRestore()
    vi.unstubAllGlobals()
  }
})
