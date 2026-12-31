// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { expect, it } from 'vitest'
import { useTitleName } from './useTitleName.js'

it('keeps an older name with filler words until its title changes, then follows the title', () => {
  const { result } = renderHook(() => useTitleName('Cats and dogs', 'cats-and-dogs'))
  expect(result.current).toMatchObject({ name: 'cats-and-dogs', changed: false })
  act(() => result.current.setTitle('Cats and birds'))
  expect(result.current.name).toBe('cats-birds')
})

it('never changes a name typed by hand', () => {
  const { result } = renderHook(() => useTitleName('Cats and dogs', 'the-pets'))
  act(() => result.current.setTitle('Cats and birds'))
  expect(result.current.name).toBe('the-pets')
})
