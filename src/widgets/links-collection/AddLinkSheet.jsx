import { useState } from 'react'
import { Info } from '@phosphor-icons/react'
import { toast } from 'sonner'
import BottomSheet, { SheetActions } from '@/components/BottomSheet.jsx'
import TitleNameFields from '@/components/TitleNameFields.jsx'
import { Button } from '@/components/ui/button.jsx'
import { Input } from '@/components/ui/input.jsx'
import { Label } from '@/components/ui/label.jsx'
import { useTitleName } from '@/hooks/useTitleName.js'
import DestinationList, { noteName, unavailableNote } from './DestinationList.jsx'
import { preloadSiteIcon } from './captureLinkPreview.js'
import { destinationRows, webLink, withLink } from './linksCollection.js'


// Writes a link into one of the collection folder's notes, or into a new one: the folder's structure lists its notes and,
// in every folder, New note… (a title and a file name, like any new note). `target`: where it starts, { kind: 'file' | 'new', path }
// (a note, or a folder for a new note); else the first note, else New note in the folder itself. `file`: a collection of one
// note, which is the only place (no Save in). A link the collection
// already has says where it is, and can still be added. A link title (optional) is written as [title](link), else the bare link. The link is added as a local change (`services.editNoteText`, `addNote`)
export default function AddLinkSheet({ services, folder, file, links, url: startUrl = '', target: start, onClose }) {
  const rows = destinationRows(folder, services.entries, services.folders)
  const [url, setUrl] = useState(startUrl)
  const [linkTitle, setLinkTitle] = useState('')
  const [target, setTarget] = useState(() => {
    const first = rows.find(r => r.kind === 'file') ?? rows.find(r => r.kind === 'new')
    return file ? { kind: 'file', path: file } : start ?? { kind: first.kind, path: first.path }
  })
  const [error, setError] = useState('')
  const fields = useTitleName()
  const href = webLink(url)
  const existing = href && links.find(link => link.href === href)
  const unavailable = path => unavailableNote(services, path)

  function submit(e) {
    e.preventDefault()
    if (!href) return setError('Enter a web address, like https://example.com.')
    if (target.kind === 'file') {
      if (unavailable(target.path)) return setError(unavailable(target.path))
      services.editNoteText(target.path, text => withLink(text, href, linkTitle))
      toast.success(`Link added to ${noteName(target.path)}`)
    } else {
      if (!fields.title.trim()) return setError('Enter a title for the new note.')
      const made = services.addNote(target.path, fields.name.trim(), fields.title.trim(), withLink('', href, linkTitle))
      if (made.error) return setError(made.error)
      services.update(made.change)
      toast.success(`Link added to ${noteName(made.path)}`)
    }
    preloadSiteIcon(href)
    onClose()
  }

  return (
    <BottomSheet title="Add link" description={file ? `to ${noteName(file)}` : folder ? `to ${folder}` : undefined} onClose={onClose}>
      <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col gap-3">
        <Label className="flex-col items-start gap-1.5 leading-5">
          Link
          <Input
            type="url" placeholder="https://example.com" value={url} autoFocus={!startUrl} autoCorrect="off" autoCapitalize="none"
            onChange={e => { setUrl(e.target.value); setError('') }}
          />
        </Label>
        <Label className="flex-col items-start gap-1.5 leading-5">
          Link title (optional)
          <Input type="text" placeholder="Shown on the card" value={linkTitle} autoCapitalize="sentences" onChange={e => setLinkTitle(e.target.value)} />
        </Label>
        {existing && (
          <p className="flex items-start gap-space-sm text-xs text-muted-foreground">
            <Info className="mt-px size-4 shrink-0" />
            <span className="min-w-0">Already in this collection{existing.file ? `, in ${existing.group ? `${existing.group.split('/').join(' / ')} / ` : ''}${noteName(existing.file)}` : ''}. You can still add it.</span>
          </p>
        )}
        {!file && <Label>Save in</Label>}
        {!file && <DestinationList services={services} folder={folder} target={target} onTarget={next => { setTarget(next); setError('') }} />}
        {target.kind === 'new' && <TitleNameFields fields={fields} onEdit={() => setError('')} />}
        {error && <p className="text-destructive-ink text-xs">{error}</p>}
        <SheetActions>
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={!href}>{existing ? 'Add anyway' : 'Add link'}</Button>
        </SheetActions>
      </form>
    </BottomSheet>
  )
}
