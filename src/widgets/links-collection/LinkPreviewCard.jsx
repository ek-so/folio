import { useState } from 'react'
import { ArrowSquareRight, Eye, EyeSlash, PencilSimple, Trash } from '@phosphor-icons/react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { toast } from 'sonner'
import ConfirmModal from '@/components/ConfirmModal.jsx'
import CopyLinkItem from '@/components/CopyLinkItem.jsx'
import MoreMenu from '@/components/MoreMenu.jsx'
import { NO_CALLOUT, ownListeners } from '@/components/NoteCard.jsx'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu.jsx'
import { useReadOnly } from '@/hooks/useRoles.js'
import { cn } from '@/lib/utils.js'
import { unavailableNote } from './DestinationList.jsx'
import LinkSheet from './LinkSheet.jsx'
import LinkTile from './LinkTile.jsx'
import MoveLinkSheet from './MoveLinkSheet.jsx'
import { withoutLink } from './linksCollection.js'

// `canDrag`: it can be dragged into another note or folder, or another place in its note (LinkDrag around it), unless its own note can't be written to
export default function LinkPreviewCard({ link, folder, services, hidden, canEdit, canDrag = false, onToggle, onRelinked }) {
  const { href, label } = link
  const notePath = link.file && `${folder ? folder + '/' : ''}${link.file}` // the note the card shows it under
  const readOnly = useReadOnly() // a reader (lib/roles.js): Copy link only
  const [removing, setRemoving] = useState(false)
  const [moving, setMoving] = useState(false)
  const [editing, setEditing] = useState(false)
  const still = !canDrag || !!unavailableNote(services, notePath)
  const { setNodeRef, listeners, transform, transition, isDragging } = useSortable({ id: href, data: { link, from: notePath }, disabled: still })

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
      <LinkTile
        link={link} folder={folder} services={services}
        tileProps={{ ref: setNodeRef, style: { transform: CSS.Translate.toString(transform), transition }, ...ownListeners(listeners) }}
        className={cn(!still && ['touch-manipulation select-none', NO_CALLOUT], isDragging && 'opacity-40')}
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
