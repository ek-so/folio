import { useState } from 'react'
import { ArrowSquareRight, Eye, EyeSlash, PencilSimple, Trash } from '@phosphor-icons/react'
import { toast } from 'sonner'
import ConfirmModal from '@/components/ConfirmModal.jsx'
import CopyLinkItem from '@/components/CopyLinkItem.jsx'
import { Favicon } from '@/components/LinkBadge.jsx'
import MoreMenu from '@/components/MoreMenu.jsx'
import { CardTile } from '@/components/ui/card-tile.jsx'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu.jsx'
import { useReadOnly } from '@/hooks/useRoles.js'
import LinkSheet from './LinkSheet.jsx'
import { PreviewImage, useLinkPreview } from './LinkPreview.jsx'
import MoveLinkSheet from './MoveLinkSheet.jsx'
import { siteIcon, withoutLink } from './linksCollection.js'

export default function LinkPreviewCard({ link, folder, services, hidden, canEdit, onToggle, onRelinked }) {
  const { href, label } = link
  const notePath = link.file && `${folder ? folder + '/' : ''}${link.file}` // the note the card shows it under
  const readOnly = useReadOnly() // a reader (lib/roles.js): Copy link only
  const [removing, setRemoving] = useState(false)
  const [moving, setMoving] = useState(false)
  const [editing, setEditing] = useState(false)
  const { entry, paths } = useLinkPreview(services, folder, href)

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

  function openSite() {
    window.open(href, '_blank', 'noopener,noreferrer')
  }

  return (
    <>
      <CardTile
        media={entry ? <PreviewImage key={entry.sha} sha={entry.sha} /> : (
          <span className="flex aspect-video w-full items-center justify-center bg-background">
            {paths && <Favicon key={href} href={href} src={siteIcon(href)} className="size-8 object-contain" />}
          </span>
        )}
        side
        title={<><span className="block truncate font-medium">{label}</span><span className="mt-0.5 block truncate text-xs text-muted-foreground">{href}</span></>}
        onClick={openSite}
        trailing={(canEdit || readOnly) && (
          <MoreMenu label={`Actions for ${label}`} inRow reveal sections={readOnly ? [<CopyLinkItem key="copy" link={href} />] : [
            <>
              <DropdownMenuItem disabled={!notePath || services.notes[notePath] === undefined || services.locked(notePath)} onSelect={() => setEditing(true)}>
                <PencilSimple /> Edit link…
              </DropdownMenuItem>
              <DropdownMenuItem disabled={!notePath || services.notes[notePath] === undefined || services.locked(notePath)} onSelect={() => setMoving(true)}>
                <ArrowSquareRight /> Move to…
              </DropdownMenuItem>
              <CopyLinkItem link={href} />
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
      {editing && <LinkSheet services={services} folder={folder} file={notePath} link={link} onRelinked={onRelinked} onClose={() => setEditing(false)} />}
      {removing && (
        <ConfirmModal
          title="Remove link?"
          description={`It's taken out of ${link.file.split('/').pop().replace(/\.md$/, '')}. The website isn't affected.`}
          onConfirm={remove}
          onClose={() => setRemoving(false)}
        />
      )}
    </>
  )
}
