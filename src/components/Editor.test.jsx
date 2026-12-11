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
