import { useState } from 'react'
import { CaretDown, Info } from '@phosphor-icons/react'
import { toast } from 'sonner'
import BottomSheet, { SheetActions } from '@/components/BottomSheet.jsx'
import TitleNameFields from '@/components/TitleNameFields.jsx'
import { Button } from '@/components/ui/button.jsx'
import { Input } from '@/components/ui/input.jsx'
import { Label } from '@/components/ui/label.jsx'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover.jsx'
import { useSingleOpen } from '@/hooks/useSingleOpen.jsx'
import { useTitleName } from '@/hooks/useTitleName.js'
import DestinationList, { noteName, unavailableNote } from './DestinationList.jsx'
import LinkPreview, { useLinkPreview } from './LinkPreview.jsx'
import { captureLinkPreview, uploadedPreview, preloadSiteIcon } from './captureLinkPreview.js'
import { destinationRows, webLink, withLink, withLinkEdited } from './linksCollection.js'


// Edit stays in the original note. Add can also target another note or create one.
export default function LinkSheet({ services, folder, file, links = [], link, onRelinked, url: startUrl = '', target: start, onClose }) {
  const initialTitle = link && link.label !== link.hostname ? link.label : ''
  const [url, setUrl] = useState(link?.href ?? startUrl)
  const [linkTitle, setLinkTitle] = useState(initialTitle)
  const [image, setImage] = useState(null)
  const [removed, setRemoved] = useState(false)
  const [busy, setBusy] = useState(false)
  const [saving, setSaving] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [choosing, setChoosing] = useSingleOpen()
  const [target, setTarget] = useState(() => {
    if (file) return { kind: 'file', path: file }
    if (start) return start
    const rows = destinationRows(folder, services.entries, services.folders)
    const first = rows.find(r => r.kind === 'file') ?? rows.find(r => r.kind === 'new')
    return { kind: first.kind, path: first.path }
  })
  const [error, setError] = useState('')
  const fields = useTitleName()
  const href = webLink(url)
  const existing = href && links.find(link => link.href === href)
  const preview = useLinkPreview(services, folder, href)
  const pending = busy || saving
  const changed = link && (link.href !== href || initialTitle !== linkTitle.trim())
  const edit = text => link ? withLinkEdited(text, link.href, linkTitle, href) : withLink(text, href, linkTitle)

  async function selectImage(file) {
    if (pending) return
    setBusy(true)
    setError('')
    try {
      setImage(await (file ? uploadedPreview(file) : captureLinkPreview()))
    } catch (err) {
      if (!['NotAllowedError', 'AbortError'].includes(err.name)) setError(err.message || 'Couldn’t load the preview.')
    } finally {
      setBusy(false)
    }
  }

  function receive(e) {
    setDragging(false)
    const files = Array.from((e.clipboardData ?? e.dataTransfer).files)
    if (!files.length) return
    e.preventDefault()
    e.stopPropagation()
    selectImage(files.find(f => f.type.startsWith('image/')) ?? files[0])
  }

  async function submit(e) {
    e.preventDefault()
    if (pending) return
    if (!href) return setError('Enter a web address, like https://example.com.')
    const { path, kind } = target
    let made
    if (kind === 'file') {
      const unavailable = unavailableNote(services, path)
      if (unavailable) return setError(unavailable)
      if (changed && edit(services.notes[path]) === services.notes[path]) return setError('This link is in a property of the note. Edit it there.')
    } else {
      if (!fields.title.trim()) return setError('Enter a title for the new note.')
      made = services.addNote(path, fields.name.trim(), fields.title.trim(), edit(''))
      if (made.error) return setError(made.error)
    }
    setSaving(true)
    try {
      if (image) {
        await services.savePreview(image, preview.paths.saved)
      } else if (removed) {
        if (preview.stored.some(services.locked)) throw new Error('This preview image is locked.')
        for (const item of preview.stored) {
          if (!services.archive(item)) throw new Error('Couldn’t remove the preview.')
        }
      }
      if (made) services.update(made.change)
      else if (!link || changed) services.editNoteText(path, edit)
      if (!link) toast.success(`Link added to ${noteName(made?.path ?? path)}`)
      if (href !== link?.href) {
        preloadSiteIcon(href)
        if (link) onRelinked?.(link.href, href)
      }
      onClose()
    } catch (err) {
      setError(err.message || 'Couldn’t save the link.')
      setSaving(false)
    }
  }

  return (
    <BottomSheet title={link ? 'Edit link' : 'Add link'} description={link ? undefined : file ? `to ${noteName(file)}` : folder ? `to ${folder}` : undefined} onClose={() => { if (!saving) onClose() }}>
      <form onSubmit={submit} onPaste={receive} onDrop={receive}
        onDragOver={e => {
          if (!e.dataTransfer.types.includes('Files')) return
          e.preventDefault()
          e.stopPropagation()
          setDragging(true)
        }}
        onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget)) setDragging(false) }}
        className="flex flex-col gap-3">
        <fieldset disabled={saving} className="flex min-w-0 flex-col gap-3">
          <Label className="flex-col items-start gap-1.5 leading-5">
            Link
            <Input
              type="text" inputMode="url" placeholder="https://example.com" value={url} autoFocus={!startUrl} autoCorrect="off" autoCapitalize="none"
              onChange={e => { setUrl(e.target.value); setRemoved(false); setError('') }}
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
          <LinkPreview href={href} preview={preview} image={image} removed={removed} busy={pending}
            dragging={dragging} onImage={selectImage}
            onRemove={() => { if (image) setImage(null); else setRemoved(true) }} />
          {!file && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="link-destination">Save in</Label>
              <Popover open={choosing} onOpenChange={setChoosing} modal>
                <div className="relative">
                  <PopoverTrigger asChild>
                    <Input id="link-destination" type="button" className="cursor-pointer truncate pr-control text-left"
                      value={target.kind === 'file' ? target.path.slice(folder ? folder.length + 1 : 0).replace(/\.md$/, '') : target.path === folder ? 'New note…' : `New note in ${target.path}`} />
                  </PopoverTrigger>
                  <CaretDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                </div>
                <PopoverContent aria-label="Save in" className="w-[var(--radix-popover-trigger-width)]">
                  <DestinationList services={services} folder={folder} target={target} onTarget={next => {
                    setTarget(next)
                    setError('')
                    setChoosing(false)
                  }} />
                </PopoverContent>
              </Popover>
            </div>
          )}
          {target.kind === 'new' && <TitleNameFields fields={fields} onEdit={() => setError('')} />}
        </fieldset>
        {(error || preview.error) && <p role="alert" className="text-destructive-ink text-xs">{error || preview.error}</p>}
        <SheetActions>
          <Button type="button" variant="secondary" disabled={saving} onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={!href || pending || (!!image && !preview.paths)}>{saving ? 'Saving…' : busy ? 'Preparing…' : link ? 'Save' : existing ? 'Add anyway' : 'Add link'}</Button>
        </SheetActions>
      </form>
    </BottomSheet>
  )
}
