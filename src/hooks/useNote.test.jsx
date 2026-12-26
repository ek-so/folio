// @vitest-environment jsdom
import { expect, it, vi } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useNote } from './useNote.js'

vi.mock('../lib/github.js', () => ({ getBlob: async sha => `text of ${sha}`, isNetworkError: () => false, isNotText: () => false }))

it('shows GitHub\'s text once its local changes are gone, never an older one on the way', async () => {
  const shown = []
  const { result, rerender } = renderHook(({ sha, edited }) => {
    const note = useNote({ sha }, edited, () => {})
    shown.push(note.content)
    return note
  }, { initialProps: { sha: 'a', edited: 'mine' } })
  await act(async () => {})
  expect(result.current.content).toBe('mine')
  rerender({ sha: 'a', edited: undefined }) // its latest version restored
  expect(result.current.content).toBe('text of a')
  rerender({ sha: 'a', edited: 'mine again' })
  shown.length = 0
  rerender({ sha: 'b', edited: undefined }) // synced
  await act(async () => {})
  expect(result.current.content).toBe('text of b')
  expect(shown).not.toContain('text of a')
})
