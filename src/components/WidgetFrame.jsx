import { createContext, useContext, useState } from 'react'
import { Trash, FolderOpen, PencilSimple, ArrowSquareRight } from '@phosphor-icons/react'
import { cn } from '@/lib/utils.js'
import { DropdownMenuItem, DropdownMenuSub, DropdownMenuSubTrigger, DropdownMenuSubContent } from './ui/dropdown-menu.jsx'
import PageIcon from './PageIcon.jsx'
import PageTitle from './PageTitle.jsx'
import Loading from './Loading.jsx'
import EmptyState from './EmptyState.jsx'
import FolderSheet from './FolderSheet.jsx'
import MoreMenu from './MoreMenu.jsx'
import { EmptyMessage } from './EmptyState.jsx'
import { useReadOnly } from '../hooks/useRoles.js'

// What the view (ViewPage) tells each widget's frame: its type icon and own `name` (Rename in its ⋯; none: the kind's title),
// `onRename()` (null while the view can't be saved), and `views` (the other views' pages, lib/pages.js) with
// `onMoveTo(viewId)` (null while the view can't be saved) for Move to view
export const WidgetContext = createContext(null)

// What every widget on a view is framed by (board, planner, pinned): its title row, then its body in one of its states.
// Title row: type icon, its name (WidgetContext's, else `title`; bold; with `onRename`, always
// `title`: a Note widget's is its note's, and its Rename renames the note) with a muted `subtitle` after a middle dot, then
// `controls` (the widget's own, such as the planner's calendar / list) and ⋯ (MoreMenu): the widget's
// own `menu` items (or `menu(close)`, for an item that closes the menu itself: an Emoji sub menu), then Rename (WidgetContext's `onRename`)
// and Move to view (a sub menu of the other views: the widget goes, as it is, to the end of the one picked), then Remove widget (red, Trash; `onRemove`, disabled
// without `canEdit`). A reader (lib/roles.js) gets only the widget's own items, those that change nothing. Body: a spinner until `ready`; "This `noun`'s settings can't be read."
// when not `readable`; with `folder` ({ name, missing, folders, sheetTitle, sheetText, onPick }) gone, "Its folder … is gone."
// and Select folder (FolderSheet: another folder for it); else `children()` (only called then: it may rely on the
// settings). `className` goes on the frame.
export default function WidgetFrame({ onRename, title, subtitle, noun, controls, expandControls, menu, onRemove, canEdit, ready, readable, folder, className, children }) {
  const [relocating, setRelocating] = useState(false) // picking another folder, its own being gone
  const [menuOpen, setMenuOpen] = useState(false)
  const own = useContext(WidgetContext)
  const readOnly = useReadOnly()
  const body = !ready ? <Loading rows={3} className="p-0" />
    : !readable ? <EmptyMessage>This {noun}'s settings can't be read.</EmptyMessage>
    : folder?.missing ? <EmptyState message={`Its folder “${folder.name}” is gone.`} action={readOnly ? undefined : { label: 'Select folder', icon: <FolderOpen />, onClick: () => setRelocating(true), disabled: !canEdit }} />
    : children()
  return (
    <section className={cn('flex shrink-0 flex-col gap-space-sm', className)}>
      <div className="flex min-h-control items-center gap-space-sm py-space-xs">
        <span className={cn('flex shrink-0 items-center pl-space-xs', expandControls && 'hidden md:flex')}>
          {own?.icon && <span className="flex size-control items-center justify-center rounded-full bg-success/15 text-success-ink">{own.icon}</span>}
        </span>
        <h2 className={cn('flex min-w-0 flex-1 items-baseline gap-space-xs px-space-xs', expandControls && 'sr-only md:not-sr-only md:max-w-1/2 md:flex-initial md:px-space-xs')}>
          <span className={cn('truncate text-base font-bold', subtitle && 'max-w-2/3 shrink-0')}>{onRename !== undefined ? title : own?.name ?? title}</span>
          {subtitle && (
            <>
              <span aria-hidden="true" className="text-muted-foreground">·</span>
              <span className="truncate text-base text-muted-foreground" title={subtitle}>{subtitle}</span>
            </>
          )}
        </h2>
        {controls}
        <MoreMenu
          label={`${noun[0].toUpperCase()}${noun.slice(1)} actions`}
          open={menuOpen} onOpenChange={setMenuOpen}
          sections={[
            typeof menu === 'function' ? menu(() => setMenuOpen(false)) : menu,
            own && !readOnly && <>
              <DropdownMenuItem disabled={!(onRename !== undefined ? onRename : own.onRename)} onSelect={onRename !== undefined ? onRename : own.onRename}><PencilSimple /> Rename</DropdownMenuItem>
              <DropdownMenuSub>
                <DropdownMenuSubTrigger disabled={!own.onMoveTo || !own.views?.length}><ArrowSquareRight /> Move to view</DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                  {own.views?.map(v => (
                    <DropdownMenuItem key={v.id} onSelect={() => own.onMoveTo(v.id)}><PageIcon page={v} /> <span className="min-w-0 truncate"><PageTitle page={v} /></span></DropdownMenuItem>
                  ))}
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            </>,
            !readOnly && <DropdownMenuItem variant="destructive" disabled={!canEdit} onSelect={onRemove}><Trash /> Remove widget</DropdownMenuItem>,
          ]}
        />
      </div>
      {body}
      {relocating && folder && (
        <FolderSheet title={folder.sheetTitle} folders={folder.folders} onPick={name => { folder.onPick(name); return null }} onClose={() => setRelocating(false)}>
          <p className="text-muted-foreground text-xs">{folder.sheetText}</p>
        </FolderSheet>
      )}
    </section>
  )
}
