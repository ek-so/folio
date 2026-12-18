// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { TooltipProvider } from '@/components/ui/tooltip.jsx'
import MoveLinkSheet from './MoveLinkSheet.jsx'
import LinkSheet from './LinkSheet.jsx'

vi.mock('./captureLinkPreview.js', () => ({
  previewPaths: async () => ({ saved: 'preview.jpg', legacy: 'legacy.jpg' }),
  uploadedPreview: async file => file,
  preloadSiteIcon: vi.fn(),
}))
vi.mock('@/hooks/useBlob.js', () => ({ useBlob: () => ({ base64: 'abcd' }) }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const href = 'https://example.com/'
const link = { href, label: 'Example', hostname: 'example.com' }
const image = new File(['image'], 'shot.png', { type: 'image/png' })

function open(editing, stored = false) {
  vi.stubGlobal('matchMedia', () => ({ matches: editing, addEventListener() {}, removeEventListener() {} }))
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL() { return 'blob:shot' }
    static revokeObjectURL() {}
  })
  const services = {
    locked: () => false,
    notes: { 'links.md': '[Example](https://example.com/)' },
    previewEntry: path => stored && path === 'preview.jpg' ? { sha: 'old' } : undefined,
    editNoteText: vi.fn(), savePreview: vi.fn(), archive: vi.fn(() => true),
  }
  render(<LinkSheet folder="" services={services} file="links.md" url={href} link={editing ? link : undefined} onClose={vi.fn()} />)
  return services
}

test('pasting a screenshot in Edit saves only the image', async () => {
  const services = open(true, true)
  fireEvent.paste(screen.getByDisplayValue(href), { clipboardData: { files: [image] } })
  await screen.findByAltText('Selected screenshot')
  expect(services.savePreview).not.toHaveBeenCalled()
  fireEvent.click(screen.getByText('Save'))
  await waitFor(() => expect(services.savePreview).toHaveBeenCalledWith(image, 'preview.jpg'))
  expect(services.editNoteText).not.toHaveBeenCalled()
})

test('failed drop upload keeps the draft for retry without adding a duplicate link', async () => {
  const services = open(false)
  services.savePreview.mockRejectedValueOnce(new Error('Storage full'))
  fireEvent.drop(screen.getByText('Choose image'), { dataTransfer: { files: [image] } })
  await screen.findByAltText('Selected screenshot')
  const add = screen.getByRole('button', { name: 'Add link' })
  fireEvent.click(add)
  await screen.findByText('Storage full')
  expect(services.editNoteText).not.toHaveBeenCalled()
  fireEvent.click(add)
  await waitFor(() => expect(services.editNoteText).toHaveBeenCalledOnce())
})

test('confirming removal then cancelling Edit leaves the shared image alone', async () => {
  const services = open(true, true)
  fireEvent.click(await screen.findByText('Remove'))
  fireEvent.click(screen.getAllByText('Remove').at(-1))
  fireEvent.click(screen.getByText('Cancel'))
  expect(services.archive).not.toHaveBeenCalled()
})

test('mobile image selection is saved with the new link', async () => {
  const services = open(false)
  fireEvent.change(screen.getByLabelText('Preview (optional)'), { target: { files: [image] } })
  await screen.findByAltText('Selected screenshot')
  fireEvent.click(screen.getByRole('button', { name: 'Add link' }))
  await waitFor(() => expect(services.editNoteText).toHaveBeenCalledOnce())
  expect(services.savePreview).toHaveBeenCalledWith(image, 'preview.jpg')
})

test('removal archives the shared image only on Save', async () => {
  const services = open(true, true)
  fireEvent.click(await screen.findByText('Remove'))
  fireEvent.click(screen.getAllByText('Remove').at(-1))
  expect(services.archive).not.toHaveBeenCalled()
  fireEvent.click(screen.getByText('Save'))
  expect(services.archive).toHaveBeenCalledWith('preview.jpg')
  expect(services.editNoteText).not.toHaveBeenCalled()
})

test('Save in closes after selection and adds the link to the selected note', async () => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }))
  const services = {
    locked: () => false, previewEntry: () => undefined, editNoteText: vi.fn(),
    entries: { 'a.md': {}, 'b.md': {} }, folders: [], notes: { 'a.md': '', 'b.md': '' },
  }
  render(<LinkSheet folder="" services={services} url={href} onClose={vi.fn()} />)
  const field = screen.getByLabelText('Save in')
  expect(field.value).toBe('a')
  fireEvent.click(field)
  fireEvent.click(await screen.findByText('b'))
  expect(field.value).toBe('b')
  expect(field.getAttribute('aria-expanded')).toBe('false')
  fireEvent.click(screen.getByRole('button', { name: 'Add link' }))
  expect(services.editNoteText).toHaveBeenCalledWith('b.md', expect.any(Function))
})

test('Move searches all notes and requires a current selection before moving', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }))
  const notes = { 'work/source.md': '[Example](https://example.com/)', 'work/local.md': '', 'books/reading.md': '' }
  const services = {
    notes, folders: ['work', 'books'], entries: Object.fromEntries(Object.keys(notes).map(path => [path, {}])),
    locked: () => false, editNoteText: vi.fn((path, edit) => { notes[path] = edit(notes[path]) }),
  }
  render(<TooltipProvider><MoveLinkSheet folder="work" services={services} link={{ ...link, file: 'source.md' }} onClose={vi.fn()} /></TooltipProvider>)
  const search = screen.getByLabelText('Move to')
  const move = screen.getByRole('button', { name: 'Move' })
  expect(screen.queryByText('reading')).toBeNull()
  fireEvent.change(search, { target: { value: 'BOOKS read' } })
  expect(move.disabled).toBe(true)
  fireEvent.click(screen.getByText('reading'))
  expect(services.editNoteText).not.toHaveBeenCalled()
  fireEvent.change(search, { target: { value: 'missing' } })
  expect(move.disabled).toBe(true)
  fireEvent.click(screen.getByLabelText('Clear search'))
  expect(screen.getByText('local')).toBeTruthy()
  fireEvent.change(search, { target: { value: 'reading' } })
  fireEvent.click(screen.getByText('reading'))
  fireEvent.click(move)
  expect(notes['books/reading.md']).toContain('[Example](https://example.com/)')
  expect(notes['work/source.md']).not.toContain(href)
})
