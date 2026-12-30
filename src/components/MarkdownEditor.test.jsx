// @vitest-environment jsdom
import { useState } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import MarkdownEditor from './MarkdownEditor.jsx'

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  document.execCommand = () => false
})
afterEach(() => { cleanup(); vi.unstubAllGlobals(); delete document.execCommand })

// Pastes an image over "hello", then runs `meanwhile` before it's stored: the text after
async function pasted(meanwhile) {
  let stored
  const Note = () => {
    const [text, setText] = useState('hello world')
    return <MarkdownEditor content={text} onChange={setText} onDone={() => {}} label="Note" onAttach={() => new Promise(resolve => { stored = resolve })} />
  }
  render(<Note />)
  const box = screen.getByRole('textbox', { name: 'Note' })
  box.setSelectionRange(0, 5)
  fireEvent.select(box)
  fireEvent.paste(box, { clipboardData: { files: [new File(['x'], 'i.png')], getData: () => '' } })
  meanwhile(box)
  await act(async () => stored(['![](i.png)']))
  return box.value
}

it('ends editing on Escape wherever the focus is, unless it closes something open over the note', () => {
  const onDone = vi.fn()
  render(<><MarkdownEditor content="hello" onChange={() => {}} onDone={onDone} label="Note" /><button>Other</button></>)
  screen.getByRole('textbox', { name: 'Note' }).focus()
  fireEvent.keyDown(document.activeElement, { key: 'Escape' })
  expect(onDone).toHaveBeenCalledTimes(1)
  document.activeElement.blur()
  fireEvent.keyDown(document.body, { key: 'Escape' })
  expect(onDone).toHaveBeenCalledTimes(2)
  const menu = document.body.appendChild(document.createElement('div'))
  menu.setAttribute('role', 'menu')
  menu.dataset.state = 'open'
  fireEvent.keyDown(screen.getByRole('button', { name: 'Other' }), { key: 'Escape' })
  expect(onDone).toHaveBeenCalledTimes(2)
  menu.remove()
})

it('puts a pasted image in place of what was selected', async () => {
  expect(await pasted(() => {})).toBe('![](i.png) world')
})

it('never overwrites what was typed while the image was stored', async () => {
  expect(await pasted(box => {
    fireEvent.change(box, { target: { value: 'My new text world' } })
    box.setSelectionRange(11, 11)
  })).toBe('My new text![](i.png) world')
})
