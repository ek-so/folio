import { useState } from 'react'
import { Trash, X } from '@phosphor-icons/react'
import MoreMenu from './MoreMenu.jsx'
import ConfirmModal from './ConfirmModal.jsx'
import { DropdownMenuItem } from './ui/dropdown-menu.jsx'
import { useSingleOpen } from '../hooks/useSingleOpen.jsx'
import { own } from '@/lib/utils.js'

// The ⋯ of every individual item in the note preview, on its right (the drag handle's counterpart on the left): a list
// item, a heading, a paragraph, a table, a quote… `noun` names it in the dialog. Its menu: what only this kind of item
// offers (`extra`: a list item's Flag as, a table's Sort by; `onUnflag`, given only while it has a flag: Remove flag, confirmed), then Remove (the item with what belongs to it, confirmed: `removes` says what
// goes with it, in the dialog), the same for all; none without `onRemove` (a note that can't be edited: a table's Sort by alone).
export default function BlockMenu({ noun, removes, extra, onUnflag, onRemove }) {
  const [open, setOpen] = useSingleOpen()
  const [removing, setRemoving] = useState(false)
  const [unflagging, setUnflagging] = useState(false)
  return (
    <>
      <span {...own} className="contents">
        <MoreMenu
          small label={`More actions for this ${noun}`} open={open} onOpenChange={setOpen}
          sections={[<>{extra}{onUnflag && <DropdownMenuItem onSelect={() => setUnflagging(true)}><X /> Remove flag</DropdownMenuItem>}</>, onRemove && <DropdownMenuItem variant="destructive" onSelect={() => setRemoving(true)}><Trash /> Remove</DropdownMenuItem>]}
        />
      </span>
      {removing && (
        <ConfirmModal
          title={`Remove this ${noun}?`} description={removes ?? 'It is taken out of the note.'}
          onConfirm={() => { setRemoving(false); onRemove() }} onClose={() => setRemoving(false)}
        />
      )}
      {unflagging && (
        <ConfirmModal
          title="Remove this flag?" description="The item stays in the note."
          onConfirm={() => { setUnflagging(false); onUnflag() }} onClose={() => setUnflagging(false)}
        />
      )}
    </>
  )
}
