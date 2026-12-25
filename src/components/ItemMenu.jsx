import { createContext, useContext, useState } from 'react'
import { PencilSimple, Trash, Folder, Rows, SquaresFour, Columns, Copy, Lock, LockOpen, FolderOpen, GithubLogo, Export, FilePdf, FileTxt, ClockCounterClockwise } from '@phosphor-icons/react'
import { DropdownMenuItem, DropdownMenuSub, DropdownMenuSubTrigger, DropdownMenuSubContent } from './ui/dropdown-menu.jsx'
import { Segmented } from './ui/segmented.jsx'
import RenameModal from './RenameModal.jsx'
import DeleteModal from './DeleteModal.jsx'
import MoveModal from './MoveModal.jsx'
import { EmojiSubmenu } from './EmojiPicker.jsx'
import CopyLinkItem from './CopyLinkItem.jsx'
import MoreMenu from './MoreMenu.jsx'
import { useShareLink } from '../hooks/useShareLink.js'
import { useReadOnly } from '../hooks/useRoles.js'
import { useIsDesktop } from '../hooks/useIsDesktop.js'

// What every item's ⋯ does, given once by App: `onRename(item, name, title)` and `onMove(item, folder)` (an error
// message or null), `onDuplicate(item)`, `onDelete(item)` (to the archive), `folders` (Move's choices), `isLocked(path)`
// and `onToggleLock(path)` (null while locks can't be saved), `inFileManager` (File manager is the page) and
// `onOpenInFiles(item)` (opens it there), and
// `githubUrl(item)` (where it is on GitHub; undefined when GitHub doesn't have it yet), `onExport(item, 'pdf' | 'txt')` and
// `onHistory(item)` (a note: its Version history)
export const ItemActionsContext = createContext(null)

// The ⋯ of a file or folder ({ name, path, type }) everywhere it shows: file manager, tree, title bar, Assets, a board's
// or planner's card, a pinned note or folder. Its sections (MoreMenu):
//   - what only this place offers (`extra`: Mark as done, Edit description, Move to column…), and Open in File manager (the
//     item itself, opened there; on every page but File manager: `inFileManager`);
//   - the core, the same everywhere: Rename · Emoji · Move to… · Duplicate (files) · Copy link · Open on GitHub · Version history and Export (notes) · Lock (files);
//     For a reader (lib/roles.js) only what changes nothing: Copy link · Open on GitHub · Version history and Export;
//   - Remove (to the archive, confirmed; none for a locked file), or `remove` ({ label, onSelect }, confirmed by the caller:
//     a pinned item's Remove from widget); none for a reader.
// With no `item` (the root folder; a pinned item that's gone) only `extra` and `remove` show. `view` / `onView` (File
// manager's title bar): an icon-only List | Cards | Columns switch on top (Columns from 768px). `inList`: inside a row (a
// medium quiet ⋯), `hoverReveal`: hidden until the row is hovered, with a mouse (MoreMenu). `label`: the ⋯'s aria-label.
const VIEWS = [['list', 'List', Rows], ['cards', 'Cards', SquaresFour], ['columns', 'Columns', Columns]]

export default function ItemMenu({ item, extra, remove, view, onView, inList, hoverReveal, label = 'More actions', className }) {
  const actions = useContext(ItemActionsContext)
  const shareLink = useShareLink()
  const [renaming, setRenaming] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [moving, setMoving] = useState(false)
  const [open, setOpen] = useState(false)
  const desktop = useIsDesktop()
  const readOnly = useReadOnly()
  const file = item && item.type !== 'dir'
  const locked = file && actions.isLocked(item.path)
  const github = open && item && actions.githubUrl(item) // worked out only while the menu is open

  const core = item && <>
    {!readOnly && <>
      <DropdownMenuItem onSelect={() => setRenaming(true)}><PencilSimple /> Rename</DropdownMenuItem>
      <EmojiSubmenu path={item.path} onDone={() => setOpen(false)} />
      <DropdownMenuItem onSelect={() => setMoving(true)}><Folder /> Move to…</DropdownMenuItem>
      {file && <DropdownMenuItem onSelect={() => actions.onDuplicate(item)}><Copy /> Duplicate</DropdownMenuItem>}
    </>}
    <CopyLinkItem link={shareLink(item.path, item.type === 'dir')} />
    {github && (
      <DropdownMenuItem asChild>
        <a href={github} target="_blank" rel="noreferrer"><GithubLogo /> Open on GitHub</a>
      </DropdownMenuItem>
    )}
    {file && item.path.endsWith('.md') && <DropdownMenuItem onSelect={() => actions.onHistory(item)}><ClockCounterClockwise /> Version history</DropdownMenuItem>}
    {file && item.path.endsWith('.md') && (
      <DropdownMenuSub>
        <DropdownMenuSubTrigger><Export /> Export</DropdownMenuSubTrigger>
        <DropdownMenuSubContent>
          <DropdownMenuItem onSelect={() => actions.onExport(item, 'pdf')}><FilePdf /> PDF</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => actions.onExport(item, 'txt')}><FileTxt /> Text</DropdownMenuItem>
        </DropdownMenuSubContent>
      </DropdownMenuSub>
    )}
    {file && !readOnly && (
      <DropdownMenuItem disabled={!actions.onToggleLock} onSelect={() => actions.onToggleLock(item.path)}>
        {locked ? <><LockOpen /> Unlock</> : <><Lock /> Lock</>}
      </DropdownMenuItem>
    )}
  </>
  const removal = readOnly ? null : remove
    ? <DropdownMenuItem variant="destructive" disabled={!remove.onSelect} onSelect={remove.onSelect}><Trash /> {remove.label}</DropdownMenuItem>
    : item && !locked && <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(true)}><Trash /> Remove</DropdownMenuItem>

  return (
    <>
      <MoreMenu
        label={label} inRow={inList} reveal={hoverReveal} className={className} open={open} onOpenChange={setOpen}
        sections={[
          onView && (
            <div className="p-space-xs">
              <Segmented stretch value={view} onChange={onView} options={desktop ? VIEWS : VIEWS.filter(([v]) => v !== 'columns')} label="View" iconOnly />
            </div>
          ),
          <>
            {extra}
            {item && !actions.inFileManager && <DropdownMenuItem onSelect={() => actions.onOpenInFiles(item)}><FolderOpen /> Open in File manager</DropdownMenuItem>}
          </>,
          core,
          removal,
        ]}
      />

      {renaming && (
        <RenameModal
          item={item}
          onRename={(name, title) => {
            const err = actions.onRename(item, name, title)
            if (!err) setRenaming(false)
            return err
          }}
          onClose={() => setRenaming(false)}
        />
      )}

      {deleting && (
        <DeleteModal
          item={item}
          onDelete={() => { setDeleting(false); actions.onDelete(item) }}
          onClose={() => setDeleting(false)}
        />
      )}

      {moving && (
        <MoveModal
          item={item}
          folders={actions.folders}
          onMove={actions.onMove}
          onClose={() => setMoving(false)}
        />
      )}
    </>
  )
}
