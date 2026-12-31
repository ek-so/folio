import { useState } from 'react'
import { kebab, nameFromTitle } from '../lib/changes.js'

// The state of a note's Title and File name fields (TitleNameFields): the name follows the title (`nameFromTitle`) until it's
// typed in. Starting from a note's own (`title`, `name`), it stays as it is until the title changes, and then follows only if
// it came from the title: with its filler words left out, or kept as in older names.
// An emptied name falls back to the title's: `suggestion` is shown as the empty field's placeholder, and `name` is that.
// Returns { title, name, typedName, suggestion, setTitle, setName, changed } (`typedName`: the field's text; `changed`: either differs from the start)
export function useTitleName(initialTitle = '', initialName = '') {
  const [title, setTitle] = useState(initialTitle)
  const [typed, setTyped] = useState([nameFromTitle(initialTitle), kebab(initialTitle)].includes(initialName) ? null : initialName)
  const suggestion = nameFromTitle(title)
  const typedName = typed ?? (title.trim() === initialTitle.trim() ? initialName : suggestion)
  const name = typedName.trim() ? typedName : suggestion
  return { title, name, typedName, suggestion, setTitle, setName: setTyped, changed: title.trim() !== initialTitle || name.trim() !== initialName }
}
