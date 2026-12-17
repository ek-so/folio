import { useEffect, useState } from 'react'
import { ArrowSquareRight, Camera, Eye, EyeSlash, PencilSimple, Trash } from '@phosphor-icons/react'
import { toast } from 'sonner'
import BottomSheet, { SheetActions } from '@/components/BottomSheet.jsx'
import ConfirmModal from '@/components/ConfirmModal.jsx'
import { Button } from '@/components/ui/button.jsx'
import { Input } from '@/components/ui/input.jsx'
import { Label } from '@/components/ui/label.jsx'
import { Favicon } from '@/components/LinkBadge.jsx'
import MoreMenu from '@/components/MoreMenu.jsx'
import { CardTile } from '@/components/ui/card-tile.jsx'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu.jsx'
import { useBlob } from '@/hooks/useBlob.js'
import { captureLinkPreview, preloadSiteIcon, previewPaths } from './captureLinkPreview.js'
import MoveLinkSheet from './MoveLinkSheet.jsx'
import { siteIcon, webLink, withLinkEdited, withoutLink } from './linksCollection.js'

export default function LinkPreviewCard({ link, folder, services, hidden, canEdit, onToggle, onRelinked }) {
  const { href, label } = link
  const notePath = link.file && `${folder ? folder + '/' : ''}${link.file}` // the note the card shows it under
  const [removing, setRemoving] = useState(false)
  const [moving, setMoving] = useState(false)
  const [editing, setEditing] = useState(null) // { url, title, error? } while the Edit link sheet is open
  const [paths, setPaths] = useState(null)
  const [picking, setPicking] = useState(false)
  const [busy, setBusy] = useState(false)
  const path = paths?.saved
  const entry = paths && (services.previewEntry(path) ?? services.entries[paths.legacy])
  const supported = typeof navigator.mediaDevices?.getDisplayMedia === 'function'

  useEffect(() => {
    let active = true
    previewPaths(folder, href).then(next => { if (active) setPaths(next) }, () => {})
    return () => { active = false }
  }, [folder, href])

  // Takes the link out of its note (the one it's listed under); the card goes with it unless another note has it too
  function remove() {
    setRemoving(false)
    if (withoutLink(services.notes[notePath] ?? '', href) === services.notes[notePath]) {
      toast.error('This link is in a property of the note. Edit it there.')
      return
    }
    services.editNoteText(notePath, text => withoutLink(text, href))
    toast.success('Link removed')
  }

  // The link rewritten in its note as [title](address) (no title: the bare address), everywhere the note has it; a new address
  // keeps it hidden if it was (`onRelinked`)
  function saveEdit() {
    const next = webLink(editing.url)
    if (!next) return setEditing({ ...editing, error: 'Enter a web address, like https://example.com.' })
    const text = services.notes[notePath] ?? ''
    const edited = withLinkEdited(text, href, editing.title, next)
    if (edited === text) {
      setEditing(null)
      if (next !== href || editing.title.trim() !== (label === link.hostname ? '' : label)) toast.error('This link is in a property of the note. Edit it there.')
      return
    }
    services.editNoteText(notePath, t => withLinkEdited(t, href, editing.title, next))
    if (next !== href) {
      preloadSiteIcon(next)
      onRelinked?.(href, next)
    }
    setEditing(null)
  }

  function openSite() {
    window.open(href, '_blank', 'noopener,noreferrer')
  }

  function startCapture() {
    openSite()
    setPicking(true)
  }

  async function capture() {
    setBusy(true)
    try {
      const image = await captureLinkPreview()
      await services.savePreview(image, path)
      setPicking(false)
      toast.success('Preview saved')
    } catch (error) {
      if (error.name !== 'NotAllowedError' && error.name !== 'AbortError') {
        toast.error(error.message || 'Couldn’t capture the preview.')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <CardTile
        media={entry ? <PreviewImage key={entry.sha} sha={entry.sha} /> : (
          <span className="flex aspect-video w-full items-center justify-center bg-background">
            {paths && <Favicon key={href} href={href} src={siteIcon(href)} className="size-8 object-contain" />}
          </span>
        )}
        titleFirst
        title={<><span className="block truncate font-medium">{label}</span><span className="block truncate text-xs text-muted-foreground">{href}</span></>}
        onClick={openSite}
        trailing={canEdit && (
          <MoreMenu label={`Actions for ${label}`} inRow sections={[
            <>
              <DropdownMenuItem disabled={!notePath || services.notes[notePath] === undefined || services.locked(notePath)} onSelect={() => setEditing({ url: href, title: label === link.hostname ? '' : label })}>
                <PencilSimple /> Edit link…
              </DropdownMenuItem>
              <DropdownMenuItem disabled={!notePath || services.notes[notePath] === undefined || services.locked(notePath)} onSelect={() => setMoving(true)}>
                <ArrowSquareRight /> Move to…
              </DropdownMenuItem>
              <DropdownMenuItem disabled={busy || !path || !supported || services.locked(path)} onSelect={startCapture}>
                <Camera />{busy ? 'Capturing…' : !supported ? 'Capture unavailable' : entry ? 'Replace preview…' : 'Capture preview…'}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={onToggle}>
                {hidden ? <Eye /> : <EyeSlash />}{hidden ? 'Show link' : 'Hide link'}
              </DropdownMenuItem>
            </>,
            <DropdownMenuItem variant="destructive" disabled={!notePath || services.notes[notePath] === undefined || services.locked(notePath)} onSelect={() => setRemoving(true)}>
              <Trash /> Remove link
            </DropdownMenuItem>,
          ]} />
        )}
      />
      {moving && <MoveLinkSheet services={services} folder={folder} link={link} onClose={() => setMoving(false)} />}
      {editing && (
        <BottomSheet title="Edit link" onClose={() => setEditing(null)}>
          <form onSubmit={e => { e.preventDefault(); saveEdit() }} className="flex flex-col gap-3">
            <Label className="flex-col items-start gap-1.5 leading-5">
              Link
              <Input type="url" value={editing.url} autoFocus autoCorrect="off" autoCapitalize="none" onChange={e => setEditing({ ...editing, url: e.target.value, error: '' })} />
            </Label>
            <Label className="flex-col items-start gap-1.5 leading-5">
              Link title (optional)
              <Input type="text" placeholder={link.hostname} value={editing.title} autoCapitalize="sentences" onChange={e => setEditing({ ...editing, title: e.target.value })} />
            </Label>
            {editing.error && <p className="text-destructive-ink text-xs">{editing.error}</p>}
            <SheetActions>
              <Button type="button" variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
              <Button type="submit" disabled={!editing.url.trim()}>Save</Button>
            </SheetActions>
          </form>
        </BottomSheet>
      )}
      {removing && (
        <ConfirmModal
          title="Remove link?"
          description={`It's taken out of ${link.file.split('/').pop().replace(/\.md$/, '')}. The website isn't affected.`}
          onConfirm={remove}
          onClose={() => setRemoving(false)}
        />
      )}
      {picking && (
        <BottomSheet
          title={entry ? 'Replace preview' : 'Capture preview'}
          description="Once the website loads, return here and choose its tab in the browser picker."
          onClose={() => setPicking(false)}
        >
          <SheetActions>
            <Button onClick={capture} disabled={busy || !canEdit || services.locked(path)}>
              <Camera />{busy ? 'Capturing…' : 'Choose tab'}
            </Button>
          </SheetActions>
        </BottomSheet>
      )}
    </>
  )
}

function PreviewImage({ sha }) {
  const { base64, error } = useBlob(sha)
  if (base64) return <img src={`data:image/jpeg;base64,${base64}`} alt="" className="aspect-video w-full object-cover" />
  return (
    <span className="flex aspect-video w-full items-center justify-center bg-muted px-space text-muted-foreground">
      {error === 'offline' ? 'Preview unavailable offline' : error ? 'Preview couldn’t load' : 'Loading preview…'}
    </span>
  )
}
