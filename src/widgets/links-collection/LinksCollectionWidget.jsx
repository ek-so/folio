import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowsInLineVertical, CaretRight, Eye, EyeSlash, FolderOpen, MagnifyingGlass, Note, Plus } from '@phosphor-icons/react'
import { SortableContext, rectSortingStrategy } from '@dnd-kit/sortable'
import { useGridColumns } from '@/hooks/useGridColumns.js'
import BottomSheet from '@/components/BottomSheet.jsx'
import EmptyState, { EMPTY, EmptyBox, EmptyMessage } from '@/components/EmptyState.jsx'
import WidgetFrame from '@/components/WidgetFrame.jsx'
import { Badge } from '@/components/ui/badge.jsx'
import { Button } from '@/components/ui/button.jsx'
import { SearchInput } from '@/components/ui/search-input.jsx'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu.jsx'
import FileIcon from '@/components/FileIcon.jsx'
import { withoutEmoji } from '@/lib/icons.js'
import MoreMenu from '@/components/MoreMenu.jsx'
import ItemMenu from '@/components/ItemMenu.jsx'
import { fileItem } from '@/lib/folderNotes.js'
import { useReadOnly } from '@/hooks/useRoles.js'
import { Tray, TrayFooter } from '@/components/ui/tray.jsx'
import { cn } from '@/lib/utils.js'
import { unavailableNote } from './DestinationList.jsx'
import LinkSheet from './LinkSheet.jsx'
import LinkDrag, { DROP_OVER, useLinkDrop } from './LinkDrag.jsx'
import LinkPreviewCard from './LinkPreviewCard.jsx'
import SourceSheet from './SourceSheet.jsx'
import { collapseKeys, collectionLinks, collectionsPath, filterLinks, groupLinks, parseCollection, webLink, writeCollection } from './linksCollection.js'

// Link cards side by side (a preview on the left, its title on the right): one column on a phone; on a computer as many as fit,
// each at least 20rem, so its text keeps at least twice the preview's width
const LINK_GRID = 'grid grid-cols-1 gap-space-sm md:grid-cols-[repeat(auto-fill,minmax(20rem,1fr))]'
const SHOWN_ROWS = 4

export default function LinksCollectionWidget({ id, services, onRemove }) {
  const { config, entries, notes } = services
  const file = config.read(collectionsPath(id))
  const settings = useMemo(() => parseCollection(file.text), [file.text])
  const hiddenPaths = settings?.hiddenPaths
  const folder = settings?.folder
  const source = settings?.file // the one note it reads, else its folder
  const folders = ['', ...services.folders]
  const { links, missing } = useMemo(() => folder === undefined
    ? { links: [], missing: 0 }
    : collectionLinks(folder, entries, notes, source, hiddenPaths), [folder, entries, notes, source, hiddenPaths])
  const [picking, setPicking] = useState(false) // choosing what to read
  const [showHidden, setShowHidden] = useState(false)
  const [adding, setAdding] = useState(null) // { url?, target? } while the Add link sheet is open
  const [dragging, setDragging] = useState(false)
  const [query, setQuery] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const body = useRef(null)
  const canEdit = services.canEdit && !!settings
  const readOnly = useReadOnly() // a reader (lib/roles.js): the links only
  const hidden = new Set(settings?.hidden)
  const visible = links.filter(link => !hidden.has(link.href))
  const found = filterLinks(visible, query)
  const searching = !!query.trim()
  const [localClosed, setLocalClosed] = useState(() => new Set())
  const [searchClosed, setSearchClosed] = useState(() => new Set())
  const closedGroups = searching ? searchClosed : canEdit ? new Set(settings.closed) : localClosed
  const groups = groupLinks(found)
  const keys = collapseKeys(groups, closedGroups)
  const hiddenLinks = links.filter(link => hidden.has(link.href))
  const hiddenCount = hiddenLinks.length + (hiddenPaths?.length ?? 0)
  const foundHidden = searching ? filterLinks(hiddenLinks, query) : []
  const addLink = canEdit && !adding ? start => setAdding(start ?? {}) : undefined

  // A web address dropped on the widget, or pasted while the pointer is over it, opens Add link with it filled in
  const droppedLink = data => webLink((data.getData('text/uri-list') || data.getData('text/plain')).split('\n').find(line => line.trim() && !line.startsWith('#')) ?? '')
  useEffect(() => {
    if (!addLink) return undefined
    const onPaste = e => {
      if (!body.current?.matches(':hover') || e.target.closest?.('input, textarea, [contenteditable]')) return
      const href = droppedLink(e.clipboardData)
      if (!href) return
      e.preventDefault()
      setAdding({ url: href })
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [!!addLink])
  // What it reads, `{ folder }` or `{ file }`; `first` makes a new note, in the same step
  const pick = (next, first = ch => ch) => services.update(ch => writeCollection(config, id, { ...settings, file: undefined, ...next })(first(ch)))
  const noteGone = !!source && !entries[source]
  const unhide = hrefs => services.update(ch => {
    const current = parseCollection(config.readIn(ch, collectionsPath(id)))
    if (!current) return ch
    return writeCollection(config, id, { ...current, hidden: current.hidden.filter(href => !hrefs.includes(href)) })(ch)
  })
  // A link whose address was edited stays hidden if it was
  const relinked = (from, to) => services.update(ch => {
    const current = parseCollection(config.readIn(ch, collectionsPath(id)))
    if (!current?.hidden.includes(from)) return ch
    return writeCollection(config, id, { ...current, hidden: current.hidden.map(href => href === from ? to : href) })(ch)
  })
  const toggle = (href, field = 'hidden') => services.update(ch => {
    const current = parseCollection(config.readIn(ch, collectionsPath(id)))
    if (!current) return ch
    const hidden = new Set(current[field])
    if (!hidden.delete(href)) hidden.add(href)
    return writeCollection(config, id, { ...current, [field]: [...hidden] })(ch)
  })

  const togglePath = path => toggle(path, 'hiddenPaths')

  // Which accordions are closed, kept with the widget (`closed` in its settings: how it's shown, so it syncs like its hidden links)
  const changeClosed = change => {
    if (searching) return setSearchClosed(change)
    if (!canEdit) return setLocalClosed(change)
    services.update(ch => {
      const current = parseCollection(config.readIn(ch, collectionsPath(id)))
      if (!current) return ch
      const closed = change(new Set(current.closed))
      return writeCollection(config, id, { ...current, closed: [...closed] })(ch)
    })
  }

  return (
    <>
      <WidgetFrame
        title="Links collection"
        subtitle={settings ? (source ? source.replace(/\.md$/, '') : folder || services.repoName) : undefined}
        noun="links collection widget"
        expandControls={searchOpen && links.length > 0}
        controls={links.length > 0 && (
          <LinkControls open={searchOpen} setOpen={setSearchOpen} query={query} setQuery={value => { setQuery(value); setSearchClosed(new Set()) }}
            onCollapse={keys.length ? () => changeClosed(prev => new Set([...prev, ...keys])) : undefined}
            hiddenCount={hiddenCount} onHidden={() => setShowHidden(true)} />
        )}
        onRemove={onRemove}
        canEdit={services.canEdit}
        ready={file.ready}
        readable={!!settings}
        folder={folder && !source ? { name: folder, missing: !services.folders.includes(folder), folders, sheetTitle: 'Select folder', onPick: name => pick({ folder: name }) } : undefined}
        menu={
          <>
            {!readOnly && <><DropdownMenuItem disabled={!canEdit} onSelect={() => setPicking(true)}><FolderOpen /> Select folder or note…</DropdownMenuItem>
            <DropdownMenuItem disabled={!addLink} onSelect={() => addLink()}><Plus /> Add link…</DropdownMenuItem></>}
            <DropdownMenuItem
              disabled={!settings || noteGone || (!source && !!folder && !services.folders.includes(folder))}
              onSelect={() => source ? services.revealFile(source) : services.revealFolder(folder)}
            ><FolderOpen /> Open in File manager</DropdownMenuItem>
          </>
        }
      >{() => (
        noteGone ? (
          <EmptyState message={`Its note “${source}” is gone.`} action={readOnly ? undefined : { label: 'Select note', icon: <Note />, onClick: () => setPicking(true), disabled: !canEdit }} />
        ) : <div
          ref={body}
          onDragOver={addLink && (e => { if (e.dataTransfer.types.includes('text/uri-list') || e.dataTransfer.types.includes('text/plain')) { e.preventDefault(); setDragging(true) } })}
          onDragLeave={addLink && (e => { if (!e.currentTarget.contains(e.relatedTarget)) setDragging(false) })}
          onDrop={addLink && (e => {
            setDragging(false)
            const href = droppedLink(e.dataTransfer)
            if (!href) return
            e.preventDefault()
            setAdding({ url: href })
          })}
          className={dragging ? 'rounded-lg ring-2 ring-primary ring-offset-4 ring-offset-background' : undefined}
        >
          <LinkDrag services={services} folder={folder}>{opened => (
            <LinkPreviewCards groups={groups} onHide={canEdit ? togglePath : undefined} folder={folder} services={services} canEdit={canEdit} canDrag={canEdit} opened={opened} onToggle={toggle} onRelinked={relinked} onNew={addLink} searching={searching} closed={closedGroups} onChangeClosed={changeClosed} />
          )}</LinkDrag>
          {foundHidden.length > 0 && (
            <Tray className="@container mt-space-sm">
              <div className="flex min-h-control-md items-center gap-1 pl-space-sm pr-space-xs text-sm font-semibold"><EyeSlash className="size-4 shrink-0 text-muted-foreground" />Hidden</div>
              <div className={LINK_GRID}>
                {foundHidden.map(link => (
                  <LinkPreviewCard key={JSON.stringify([folder, link.href])} link={link} folder={folder} services={services} hidden canEdit={canEdit} onToggle={() => toggle(link.href)} onRelinked={relinked} />
                ))}
              </div>
              {!readOnly && <Button variant="ghost-quiet" disabled={!canEdit} className="justify-start gap-2 px-3 text-sm font-normal" onClick={() => unhide(foundHidden.map(link => link.href))}>
                <Eye /> Show {foundHidden.length === 1 ? 'this link' : `these ${foundHidden.length} links`}
              </Button>}
            </Tray>
          )}
          {searching && !found.length && !foundHidden.length && <EmptyMessage emoji={EMPTY.found}>No links found</EmptyMessage>}
          {missing > 0 && <EmptyMessage size="sm">Some notes are still loading or unavailable on this device.</EmptyMessage>}
          {!missing && !visible.length && (
            <EmptyBox emoji={EMPTY.webLinks} action={addLink && <Button variant="secondary" onClick={() => addLink()}><Plus />Add link</Button>}>
              {(links.length || hiddenPaths?.length) ? 'All links are hidden' : 'No website links found'}
            </EmptyBox>
          )}
        </div>
      )}</WidgetFrame>
      {adding && <LinkSheet services={services} folder={folder} file={source} links={links} url={adding.url} target={adding.target} onClose={() => setAdding(null)} />}
      {picking && <SourceSheet services={services} onPick={pick} onClose={() => setPicking(false)} />}
      {showHidden && (
        <BottomSheet title="Hidden items" wide onClose={() => setShowHidden(false)}>
          {hiddenPaths?.map(path => (
            <div key={path} className="flex items-center gap-space-sm">
              <FileIcon path={path.replace(/\/$/, '')} dir={path.endsWith('/')} />
              <span className="min-w-0 flex-1 break-all text-sm">{path}</span>
              {!readOnly && <Button variant="ghost" disabled={!canEdit} onClick={() => togglePath(path)}><Eye />Show in widget</Button>}
            </div>
          ))}
          <LinkPreviewCards groups={groupLinks(hiddenLinks)} folder={folder} services={services} canEdit={canEdit} hidden onToggle={toggle} onRelinked={relinked} />
          {missing > 0 && <EmptyMessage size="sm">Some notes are still loading or unavailable on this device.</EmptyMessage>}
          {!missing && !hiddenCount && <EmptyMessage emoji={EMPTY.list}>No hidden items</EmptyMessage>}
        </BottomSheet>
      )}
    </>
  )
}

// Show the first SHOWN_ROWS rows unless expanded or searching.
function NoteLinks({ links, expanded, onExpand, onCollapse, children }) {
  const [grid, setGrid] = useState(null)
  const limit = useGridColumns(grid) * SHOWN_ROWS
  const all = expanded || links.length <= limit
  const shown = all ? links : links.slice(0, limit)
  return (
    <div ref={setGrid} className={LINK_GRID}>
      <SortableContext items={shown.map(link => link.href)} strategy={rectSortingStrategy}>{shown.map(children)}</SortableContext>
      <TrayFooter
        grid more={all ? 0 : links.length - limit} onShowMore={onExpand}
        onShowLess={expanded && onCollapse && links.length > limit ? onCollapse : undefined}
      />
    </div>
  )
}

// One accordion per subfolder (its path below the selected folder), and in it a tray per note, like a board's column: its
// name with a ▸, its cards, then Show more or Show less. The header + adds to this note.
// Both close with their ▸ (`closed` and `onChangeClosed`: kept in the widget's settings; Hidden items and a read-only view keep it
// only while open). Each new search starts expanded. `canDrag`: cards drag into other notes and folders and into another order (LinkDrag); `opened`: the
// closed folders open for that drag alone.
function LinkPreviewCards({ groups, onHide, folder, services, canEdit, canDrag, opened, hidden = false, onToggle, onRelinked, onNew, searching = false, closed: kept, onChangeClosed }) {
  const [localClosed, setClosed] = useState(() => new Set())
  const closed = kept ?? localClosed
  const [expanded, setExpanded] = useState(() => new Set()) // notes showing all their cards
  if (!groups.files.length && !groups.children.length) return null
  const flip = key => (onChangeClosed ?? setClosed)(prev => { const next = new Set(prev); if (!next.delete(key)) next.add(key); return next })
  const notes = files => files.map(({ file, links }) => {
    const open = !closed.has(`f:${file}`)
    const path = `${folder ? folder + '/' : ''}${file}`
    const add = onNew && (() => onNew({ target: { kind: 'file', path } }))
    const unavailable = add && unavailableNote(services, path)
    return (
      <NoteTray key={file} path={path} services={services}>
        <div className="flex items-center gap-space-xs">
          <button
            type="button" aria-expanded={open} onClick={() => flip(`f:${file}`)}
            className="flex min-h-control-md min-w-0 flex-1 items-center gap-space-xs rounded-sm text-left outline-none hover:text-muted-foreground focus-visible:ring-1 focus-visible:ring-ring"
          >
            <span className="flex size-control-md shrink-0 items-center justify-center">
              <CaretRight className={cn('size-4 text-muted-foreground transition-transform', open && 'rotate-90')} />
            </span>
            <FileIcon path={path} />
            <span className="min-w-0 flex-1 truncate text-sm font-semibold">{withoutEmoji(file.split('/').pop().replace(/\.md$/, ''))}</span>
          </button>
          <div className="flex items-center gap-space-sm">
            {add && (
              <Button variant="ghost-quiet" size="icon-md" aria-label="New link" tooltip={unavailable || 'New link'} disabled={!!unavailable} onClick={add}>
                <Plus />
              </Button>
            )}
            <ItemMenu item={fileItem(path)} extra={hideAction(onHide, path)} inList label={`Actions for ${file.split('/').pop()}`} />
          </div>
        </div>
        {open && (
          <NoteLinks
            links={links} expanded={searching || expanded.has(file)}
            onExpand={() => setExpanded(prev => new Set(prev).add(file))}
            onCollapse={searching ? null : () => setExpanded(prev => { const next = new Set(prev); next.delete(file); return next })}
          >
            {link => (
              <LinkPreviewCard
                key={JSON.stringify([folder, link.href])}
                link={link}
                folder={folder}
                services={services}
                hidden={hidden}
                canEdit={canEdit}
                canDrag={canDrag}
                onToggle={() => onToggle(link.href)}
                onRelinked={onRelinked}
              />
            )}
          </NoteLinks>
        )}
      </NoteTray>
    )
  })
  function folders(children) {
    return children.map(({ group, files, children }) => {
      const key = `d:${group}`
      const open = !closed.has(key) || !!opened?.has(folder ? folder + '/' + group : group)
      return (
        <Group onHide={onHide} key={group} group={group} folder={folder} services={services} open={open} onToggle={() => flip(key)}>
          {open && notes(files)}
          {open && folders(children)}
        </Group>
      )
    })
  }
  return (
    <div className="flex flex-col gap-space-sm">
      {notes(groups.files)}
      {folders(groups.children)}
    </div>
  )
}

// A note's tray: a card dropped on it moves its link into the note
function NoteTray({ path, services, children }) {
  const { setNodeRef, over } = useLinkDrop('file', path, services)
  return <Tray ref={setNodeRef} className={cn('@container ring-1 ring-inset', over ? DROP_OVER : 'bg-card ring-border')}>{children}</Tray>
}

function hideAction(onHide, path) {
  return onHide && <DropdownMenuItem onSelect={() => onHide(path)}><EyeSlash /> Hide from widget</DropdownMenuItem>
}

// Only the outer folder has a tinted surface. Subfolders share it and indent one level.
// Its header lines up with a tray's (same padding, row height and text size). Custom: the app has no accordion and shadcn's needs a package we don't have
// A card dropped on it asks for the note in it
function Group({ onHide, group, folder, services, open, onToggle, children }) {
  const path = folder ? folder + '/' + group : group
  const { setNodeRef, over } = useLinkDrop('folder', path, services)
  const nested = group.includes('/')
  return (
    <section ref={setNodeRef} className={cn('flex min-w-0 flex-col gap-space-sm', nested ? 'pl-space-sm' : 'rounded-xl bg-secondary/60 p-space-sm', !nested && open && 'rounded-b-3xl', over && [DROP_OVER, nested && 'rounded-xl'])}>
      <div className="flex items-center gap-space-sm">
        <button
          type="button" aria-expanded={open} onClick={onToggle}
          className="flex min-h-control-md min-w-0 flex-1 items-center gap-space-xs rounded-sm text-left outline-none hover:text-muted-foreground focus-visible:ring-1 focus-visible:ring-ring"
        >
          <span className="flex size-control-md shrink-0 items-center justify-center">
            <CaretRight className={cn('size-4 text-muted-foreground transition-transform', open && 'rotate-90')} />
          </span>
          <FileIcon path={path} dir />
          <span className="min-w-0 truncate text-sm font-semibold">{withoutEmoji(group.split('/').at(-1))}</span>
        </button>
        <MoreMenu inRow label={`Actions for ${group}`} sections={[
          hideAction(onHide, path + '/'),
          <DropdownMenuItem onSelect={() => services.revealFolder(path)}><FolderOpen /> Open in File manager</DropdownMenuItem>,
        ]} />
      </div>
      {open && (
        <div className="flex min-w-0 flex-col gap-space-sm pl-space-sm">
          {children}
        </div>
      )}
    </section>
  )
}

function LinkControls({ open, setOpen, query, setQuery, onCollapse, hiddenCount, onHidden }) {
  const trigger = useRef(null)
  const returnFocus = useRef(false)
  useEffect(() => {
    if (!open && returnFocus.current) {
      returnFocus.current = false
      trigger.current?.focus({ preventScroll: true })
    }
  }, [open])
  return (
    <>
      {open ? (
        <div
          className="min-w-0 flex-1"
          onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false) }}
          onMouseDown={e => { if (e.target.closest('button')) e.preventDefault() }}
        >
          <SearchInput
            autoFocus enterKeyHint="done" icon={MagnifyingGlass} placeholder="Search links…" aria-label="Search links"
            value={query} onChange={e => setQuery(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                e.preventDefault()
                returnFocus.current = true
                e.currentTarget.blur()
              }
            }}
          />
        </div>
      ) : (
        <Button ref={trigger} variant={query.trim() ? 'default' : 'ghost'} size="icon" aria-label="Search links" tooltip={query.trim() ? query : 'Search links'} onClick={() => setOpen(true)}>
          <MagnifyingGlass />
        </Button>
      )}
      {onCollapse && (
        <Button variant="ghost" size="icon" aria-label="Collapse all" tooltip="Collapse all" onClick={onCollapse}>
          <ArrowsInLineVertical />
        </Button>
      )}
      {hiddenCount > 0 && (
        <Button variant="ghost" size="icon" className="relative" aria-label={`Hidden items, ${hiddenCount}`} tooltip="Hidden items" onClick={onHidden}>
          <EyeSlash />
          <Badge aria-hidden className="pointer-events-none absolute -right-1 -top-1 h-5 min-w-5 justify-center bg-success px-1 py-0 text-xs font-semibold leading-none tabular-nums text-success-foreground">{hiddenCount}</Badge>
        </Button>
      )}
    </>
  )
}
