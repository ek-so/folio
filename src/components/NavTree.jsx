import { forwardRef, useContext, useState } from 'react'
import { NavContext } from '../hooks/useNav.js'
import { ArrowBendLeftUp, CaretDown, CaretRight } from '@phosphor-icons/react'
import { cn } from '@/lib/utils.js'
import { Button } from './ui/button.jsx'
import { ButtonGroup } from './ui/button-group.jsx'
import { Popover, PopoverTrigger, PopoverContent } from './ui/popover.jsx'
import FileIcon from './FileIcon.jsx'
import { withoutEmoji } from '../lib/icons.js'
import ItemMenu from './ItemMenu.jsx'
import { ListRow } from './ui/list-row.jsx'
import { LINK_ERRORS } from '../lib/files.js'
import { fileItem } from '../lib/folderNotes.js'
import { EmptyMessage, EMPTY } from './EmptyState.jsx'
import { Dot } from '@/components/ui/dot.jsx'

// A row of a tree: indented by `depth`, a chevron when it has children (`open`, `onToggle`), then the ListRow
// (`row`: its own props)
export function TreeRow({ depth, branch, open, onToggle, row }) {
  return (
    <ListRow
      compact
      rowProps={row.active ? { 'data-current': '' } : undefined}
      leading={<>
        {Array.from({ length: depth }, (_, level) => (
          <span key={level} aria-hidden="true" className="relative w-space-lg shrink-0 self-stretch before:absolute before:inset-y-0 before:left-[calc(var(--space-xs)+var(--spacing-control-md)/2)] before:border-l before:border-border/70" />
        ))}
        {branch ? (
          <Button
            variant="ghost-quiet" size="icon-md" className="ml-space-xs"
            aria-label={open ? 'Collapse' : 'Expand'} aria-expanded={open}
            onClick={onToggle}
          >
            <CaretRight className={cn('transition-transform', open && 'rotate-90')} />
          </Button>
        ) : <span aria-hidden="true" className="ml-space-xs w-control-md shrink-0" />}
      </>}
      {...row}
    />
  )
}

function Rows({ dir, depth }) {
  const nav = useContext(NavContext)
  return nav.listDir(dir).map(item => {
    const link = nav.symlinks[item.path] // undefined unless a symlink (then {} while loading)
    const isLink = item.path in nav.symlinks
    const folder = item.type === 'dir' // a symlinked folder isn't expanded
    const open = folder && nav.expanded.has(item.path)
    const openable = isLink ? !!link?.kind : true
    return (
      <li key={item.path}>
        <TreeRow depth={depth} branch={folder} open={open} onToggle={() => nav.onToggle(item.path)} row={{
          icon: isLink
            ? <FileIcon path={link?.path ?? item.path} dir={link?.kind === 'folder'} link />
            : <FileIcon path={item.path} dir={folder} />,
          title: withoutEmoji(item.name),
          changed: item.changed,
          dimmed: item.name.startsWith('.') || isLink,
          disabled: !openable,
          tooltip: link?.error ? `${item.name} ${LINK_ERRORS[link.error]}` : link?.path ? `Symlinked from ${link.path}` : undefined,
          onClick: () => folder ? nav.onOpenFolder(item.path) : nav.onOpenFile(item.path), // a symlink opens its source (App)
          trailing: <ItemMenu item={item} inList hoverReveal />,
          active: nav.current === item.path,
        }} />
        {open && <ul><Rows dir={item.path} depth={depth + 1} /></ul>}
      </li>
    )
  })
}

// A view's tree (`viewTree`): nodes { key, name, icon (a Phosphor icon) or path (a note; with `dir`, a folder), children? }: its
// widgets, then what each shows (a board's columns and their cards, a Pinned widget's notes and folders…). `expanded`: the
// open nodes' keys. A note or folder opens in the view; a node with children only expands and collapses.
function NodeRows({ nodes, depth, expanded, onToggle }) {
  const nav = useContext(NavContext)
  return nodes.map(node => {
    const open = expanded.has(node.key)
    const Icon = node.icon
    return (
      <li key={node.key}>
        <TreeRow depth={depth} branch={!!node.children} open={open} onToggle={() => onToggle(node.key)} row={node.path ? {
          icon: <FileIcon path={node.path} dir={node.dir} />,
          title: node.name,
          onClick: () => node.dir ? nav.onOpenFolder(node.path) : nav.onOpenFile(node.path),
          trailing: <ItemMenu item={node.dir ? { path: node.path, name: node.path.split('/').pop(), type: 'dir' } : fileItem(node.path)} inList hoverReveal />,
          active: nav.current === node.path,
        } : {
          icon: Icon && <Icon className="text-muted-foreground" />,
          title: node.name,
          onClick: () => onToggle(node.key),
        }} />
        {open && node.children?.length > 0 && <ul><NodeRows nodes={node.children} depth={depth + 1} expanded={expanded} onToggle={onToggle} /></ul>}
      </li>
    )
  })
}

// The keys of the nodes that hold `path`, so the open note shows when the tree opens
const holding = (nodes, path) => nodes.flatMap(n => {
  const inner = n.children ? holding(n.children, path) : []
  return inner.length || n.children?.some(c => c.path === path) ? [n.key, ...inner] : []
})

// The popover's scroll box, on opening: scrolls the open item (`data-current`, see TreeRow) to its middle. The box only
// gets its height once the popover is placed (its max height is the room Radix measures), so it scrolls again as the box
// settles, for the first moments only (a folder expanded later must not pull the view back). Positions come from
// offsetTop, so the popover's opening animation doesn't skew them
const SETTLE_MS = 400
const showCurrent = box => {
  if (!box) return
  const scroll = () => {
    const row = box.querySelector('[data-current]')
    if (row) box.scrollTop = row.offsetTop - (box.clientHeight - row.offsetHeight) / 2
  }
  scroll()
  const resizes = new ResizeObserver(scroll)
  resizes.observe(box)
  setTimeout(() => resizes.disconnect(), SETTLE_MS)
}

// A view's tree in the popover, the nodes holding the open note expanded
function ViewTree({ nodes, depth }) {
  const nav = useContext(NavContext)
  const [expanded, setExpanded] = useState(() => new Set(holding(nodes, nav.current)))
  const toggle = key => setExpanded(prev => { const next = new Set(prev); if (!next.delete(key)) next.add(key); return next })
  return <ul><NodeRows nodes={nodes} depth={depth} expanded={expanded} onToggle={toggle} /></ul>
}

// The look of a title that opens a menu: an outlined button in the buttons' own font, with the item's
// `icon` (FileIcon), its name, the accent dot of unsaved changes (`changed`) right after it, and ▾ on the right (RepoMenu at
// File manager's root; `caret` false: none, a file's or folder's name beside its ↑); `bare`: no outline of its own, for a
// button inside a box that has one (`FolderTreeMenu` with badges)
export const TitleMenuButton = forwardRef(function TitleMenuButton({ icon, children, changed, bare, caret = true, className, ...props }, ref) {
  return (
    <Button ref={ref} variant={bare ? 'ghost' : 'outline'} className={cn('min-w-0 max-w-full gap-space-sm px-3', className)} {...props}>
      {icon}
      <span className="truncate">{children}</span>
      {changed && <Dot aria-label="Unsaved changes" />}
      {caret && <CaretDown className="text-muted-foreground" />}
    </Button>
  )
})

// The folders holding the open item, from the root down (the open folder itself among them): `dir` 'a/b' → ['a', 'a/b']
const pathTo = dir => dir ? dir.split('/').map((_, i, parts) => parts.slice(0, i + 1).join('/')) : []

// The repo's tree in the popover, from the root, only the folders down to the open item expanded (`depth`: under the
// root row). What you open or close in it lasts while it's open, apart from File manager's own open folders
function RepoTree({ depth }) {
  const nav = useContext(NavContext)
  const [expanded, setExpanded] = useState(() => new Set(pathTo(nav.dir)))
  const onToggle = path => setExpanded(prev => { const next = new Set(prev); if (!next.delete(path)) next.add(path); return next })
  return (
    <NavContext.Provider value={{ ...nav, expanded, onToggle }}>
      <ul><Rows dir="" depth={depth} /></ul>
    </NavContext.Provider>
  )
}

// The title of a file or folder: ↑ (one level up: `onUp`) and its `name` joined in one split control (ButtonGroup), the name a
// button that opens a popover with the repo's tree from its root, only the folders
// down to the open item expanded (RepoTree), so any folder or file above it is a tap away; `badge` (symlinks pointing here) sits inside the button's outline, after ▾; on a view's page, the view's own
// tree instead (`viewTree`: its widgets and what they show). Both hang from a top row, the page they belong to (`root`: the
// view, or File manager's repo), a tap on it going back to that page's start. It opens scrolled to the open item.
// Choosing a note or folder opens it and closes the popover.
export function FolderTreeMenu({ name, changed, badge }) {
  const nav = useContext(NavContext)
  const [open, setOpen] = useState(false)
  if (!nav) return name
  const close = fn => path => { setOpen(false); fn(path) }
  const viewTree = open && nav.viewTree?.()
  const empty = nav.viewTree ? !viewTree?.length : !nav.listDir('').length
  const trigger = (
    <PopoverTrigger asChild>
      <TitleMenuButton bare={!!badge} caret={false} icon={<FileIcon path={nav.current ?? ''} dir={nav.current !== nav.file} />} changed={changed}>{withoutEmoji(name)}</TitleMenuButton>
    </PopoverTrigger>
  )
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <ButtonGroup aria-label={withoutEmoji(name)} className="min-w-0 max-w-full shrink">
        {nav.onUp && <Button variant="outline" size="icon" aria-label="Up one level" tooltip="Up one level" onClick={nav.onUp}><ArrowBendLeftUp /></Button>}
        {badge ? <span className="flex h-control min-w-0 max-w-full items-center gap-space-xs rounded-sm border border-input pr-space-xs">{trigger}{badge}</span> : trigger}
      </ButtonGroup>
      <PopoverContent className="w-80 p-space-sm" onCloseAutoFocus={e => e.preventDefault()}>
        <div ref={showCurrent} className="relative max-h-[min(60vh,calc(var(--radix-popover-content-available-height)-1rem))] overflow-y-auto overscroll-y-contain" data-no-pull>
          {nav.root && <ul><TreeRow depth={0} row={{ icon: nav.root.icon, title: nav.root.title, onClick: () => { setOpen(false); nav.root.onOpen() } }} /></ul>}
          {empty
            ? <EmptyMessage size="sm" emoji={EMPTY.folder}>{nav.viewTree ? 'Nothing on this view yet' : 'Empty folder'}</EmptyMessage>
            : (
              <NavContext.Provider value={{ ...nav, onOpenFolder: close(nav.onOpenFolder), onOpenFile: close(nav.onOpenFile) }}>
                {viewTree ? <ViewTree nodes={viewTree} depth={nav.root ? 1 : 0} /> : <RepoTree depth={nav.root ? 1 : 0} />}
              </NavContext.Provider>
            )}
        </div>
      </PopoverContent>
    </Popover>
  )
}
