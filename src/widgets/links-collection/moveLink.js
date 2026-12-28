import { toast } from 'sonner'
import { noteName, unavailableNote } from './DestinationList.jsx'
import { hasLink, withLinkMoved, withoutLink, withWritten, writtenLink } from './linksCollection.js'

// Moves the web link `href` out of the note `from`, to the end of another note (`target`: { kind: 'file', path }) or into a
// new one ({ kind: 'new', path: its folder, name, title }), as it was written (its title stays); a note that has it already
// just loses it from the first. Two local changes, told in a toast; why it can't be moved comes back as text. Move to… and
// dragging a card both go through here
export function moveLink(services, from, href, target) {
  const reason = unavailableNote(services, from) ?? (target.kind === 'file' ? unavailableNote(services, target.path) : null)
  if (reason) return reason
  const written = writtenLink(services.notes[from], href)
  if (!written) return 'This link is in a property of the note. Edit it there.'
  let to = target.path
  if (target.kind === 'file') {
    services.editNoteText(to, text => hasLink(text, href) ? text : withWritten(text, written))
  } else {
    if (!target.title) return 'Enter a title for the new note.'
    const made = services.addNote(target.path, target.name, target.title, withWritten('', written))
    if (made.error) return made.error
    services.update(made.change)
    to = made.path
  }
  services.editNoteText(from, text => withoutLink(text, href))
  toast.success(`Link moved to ${noteName(to)}`)
}

// Puts the link `href` before the link `to` of the same `note`, or `after` it; why it can't be comes back as text
export function reorderLink(services, note, href, to, after) {
  const reason = unavailableNote(services, note)
  if (reason) return reason
  if (withLinkMoved(services.notes[note], href, to, after) === null) return 'This link can’t be moved there on its own. Move it in the note.'
  services.editNoteText(note, text => withLinkMoved(text, href, to, after) ?? text)
}
