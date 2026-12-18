import { useState } from 'react'
import { toast } from 'sonner'
import BottomSheet, { SheetActions } from '@/components/BottomSheet.jsx'
import TitleNameFields from '@/components/TitleNameFields.jsx'
import { Button } from '@/components/ui/button.jsx'
import { Label } from '@/components/ui/label.jsx'
import { useTitleName } from '@/hooks/useTitleName.js'
import DestinationList, { noteName, unavailableNote } from './DestinationList.jsx'
import { destinationRows, hasLink, withoutLink, withWritten, writtenLink } from './linksCollection.js'

// Moves a link to another of the collection folder's notes, or to a new one (the same list as Add link): it goes out of the
// note the card is listed under and at the end of the other one, as it was written (its title stays); a note that has it
// already just loses it from the first. Two local changes (`services.editNoteText`, `addNote`)
export default function MoveLinkSheet({ services, folder, link, onClose }) {
  const current = `${folder ? folder + '/' : ''}${link.file}`
  const rows = destinationRows(folder, services.entries, services.folders)
  const [target, setTarget] = useState(() => {
    const other = rows.find(r => r.kind === 'file' && r.path !== current && !unavailableNote(services, r.path)) ?? rows.find(r => r.kind === 'new')
    return { kind: other.kind, path: other.path }
  })
  const [error, setError] = useState('')
  const fields = useTitleName()

  function submit(e) {
    e.preventDefault()
    const written = writtenLink(services.notes[current] ?? '', link.href)
    if (!written) return setError('This link is in a property of the note. Edit it there.')
    let name
    if (target.kind === 'file') {
      if (unavailableNote(services, target.path)) return setError(unavailableNote(services, target.path))
      services.editNoteText(target.path, text => hasLink(text, link.href) ? text : withWritten(text, written))
      name = noteName(target.path)
    } else {
      if (!fields.title.trim()) return setError('Enter a title for the new note.')
      const made = services.addNote(target.path, fields.name.trim(), fields.title.trim(), withWritten('', written))
      if (made.error) return setError(made.error)
      services.update(made.change)
      name = noteName(made.path)
    }
    services.editNoteText(current, text => withoutLink(text, link.href))
    toast.success(`Link moved to ${name}`)
    onClose()
  }

  return (
    <BottomSheet title="Move link" description={<span className="block truncate">{link.href}</span>} onClose={onClose}>
      <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col gap-3">
        <Label>Move to</Label>
        <DestinationList
          services={services} folder={folder} target={target} onTarget={next => { setTarget(next); setError('') }}
          except={current} exceptWhy="The link is in this note"
        />
        {target.kind === 'new' && <TitleNameFields fields={fields} onEdit={() => setError('')} />}
        {error && <p className="text-destructive-ink text-xs">{error}</p>}
        <SheetActions>
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit">Move</Button>
        </SheetActions>
      </form>
    </BottomSheet>
  )
}
