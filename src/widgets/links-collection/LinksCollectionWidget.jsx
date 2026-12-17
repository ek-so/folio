import { useEffect, useMemo, useRef, useState } from 'react'
import { CaretRight, Eye, EyeSlash, FolderOpen, MagnifyingGlass, Note, Plus } from '@phosphor-icons/react'
import BottomSheet from '@/components/BottomSheet.jsx'
import EmptyState, { EMPTY, EmptyBox, EmptyMessage } from '@/components/EmptyState.jsx'
import WidgetFrame from '@/components/WidgetFrame.jsx'
import { Badge } from '@/components/ui/badge.jsx'
import { Button } from '@/components/ui/button.jsx'
import { SearchInput } from '@/components/ui/search-input.jsx'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu.jsx'
import ItemMenu from '@/components/ItemMenu.jsx'
import { fileItem } from '@/lib/folderNotes.js'
import { Tray, TrayFooter } from '@/components/ui/tray.jsx'
import { cn } from '@/lib/utils.js'
import AddLinkSheet from './AddLinkSheet.jsx'
import LinkPreviewCard from './LinkPreviewCard.jsx'
import SourceSheet from './SourceSheet.jsx'
import { collectionLinks, collectionsPath, filterLinks, groupLinks, parseCollection, webLink, writeCollection } from './linksCollection.js'

const SHOWN = 16 // cards a note shows before Show more

export default function LinksCollectionWidget({ id, services, onRemove }) {
  const { config, entries, notes } = services
  const file = config.read(collectionsPath(id))
  const settings = parseCollection(file.text)
  const folder = settings?.folder
  const source = settings?.file // the one note it reads, else its folder
  const folders = ['', ...services.folders]
  const { links, missing } = useMemo(() => folder === undefined
    ? { links: [], missing: 0 }
    : collectionLinks(folder, entries, notes, source), [folder, entries, notes, source])
  const [picking, setPicking] = useState(false) // choosing what to read
  const [showHidden, setShowHidden] = useState(false)
  const [adding, setAdding] = useState(null) // { url?, target? } while the Add link sheet is open
  const [dragging, setDragging] = useState(false)
  const [query, setQuery] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const body = useRef(null)
  const canEdit = services.canEdit && !!settings
  const hidden = new Set(settings?.hidden)
  const closedGroups = new Set(settings?.closed)
  const visible = links.filter(link => !hidden.has(link.href))
  const found = filterLinks(visible, query)
  const searching = !!query.trim()
  const hiddenLinks = links.filter(link => hidden.has(link.href))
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
  const toggle = href => services.update(ch => {
    const current = parseCollection(config.readIn(ch, collectionsPath(id)))
    if (!current) return ch
    const hidden = new Set(current.hidden)
    if (!hidden.delete(href)) hidden.add(href)
    return writeCollection(config, id, { ...current, hidden: [...hidden] })(ch)
  })

  // Which accordions are closed, kept with the widget (`closed` in its settings: how it's shown, so it syncs like its hidden links)
  const flipGroup = key => services.update(ch => {
    const current = parseCollection(config.readIn(ch, collectionsPath(id)))
    if (!current) return ch
    const closed = new Set(current.closed)
    if (!closed.delete(key)) closed.add(key)
    return writeCollection(config, id, { ...current, closed: [...closed] })(ch)
  })

  return (
    <>
      <WidgetFrame
        title="Links collection"
        subtitle={settings ? (source ? source.replace(/\.md$/, '') : folder || services.repoName) : undefined}
        noun="links collection widget"
        expandControls={searchOpen && links.length > 0}
        controls={links.length > 0 && (
          <>
            {searchOpen ? (
              <div
                className="min-w-0 flex-1"
                onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setSearchOpen(false) }}
                onMouseDown={e => { if (e.target.closest('button')) e.preventDefault() }}
              >
                <SearchInput
                  autoFocus enterKeyHint="done" icon={MagnifyingGlass} placeholder="Search links…" aria-label="Search links"
                  value={query} onChange={e => setQuery(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur() }}
                />
              </div>
            ) : (
              <Button variant={searching ? 'default' : 'ghost'} size="icon" aria-label="Search links" tooltip={searching ? query : 'Search links'} onClick={() => setSearchOpen(true)}>
                <MagnifyingGlass />
              </Button>
            )}
            {hiddenLinks.length > 0 && (
              <Button variant="ghost" size="icon" className="relative" aria-label={`Hidden links, ${hiddenLinks.length}`} tooltip="Hidden links" onClick={() => setShowHidden(true)}>
                <EyeSlash />
                <Badge aria-hidden className="pointer-events-none absolute right-0.5 top-0.5 h-4 min-w-4 justify-center px-1 py-0 text-[10px] leading-none tabular-nums">{hiddenLinks.length}</Badge>
              </Button>
            )}
          </>
        )}
        onRemove={onRemove}
        canEdit={services.canEdit}
        ready={file.ready}
        readable={!!settings}
        folder={folder && !source ? { name: folder, missing: !services.folders.includes(folder), folders, sheetTitle: 'Select folder', onPick: name => pick({ folder: name }) } : undefined}
        menu={
          <>
            <DropdownMenuItem disabled={!canEdit} onSelect={() => setPicking(true)}><FolderOpen /> Select folder or note…</DropdownMenuItem>
            <DropdownMenuItem disabled={!addLink} onSelect={() => addLink()}><Plus /> Add link…</DropdownMenuItem>
            <DropdownMenuItem
              disabled={!settings || noteGone || (!source && !!folder && !services.folders.includes(folder))}
              onSelect={() => source ? services.revealFile(source) : services.revealFolder(folder)}
            ><FolderOpen /> Open in File manager</DropdownMenuItem>
          </>
        }
      >{() => (
        noteGone ? (
          <EmptyState message={`Its note “${source}” is gone.`} action={{ label: 'Select note', icon: <Note />, onClick: () => setPicking(true), disabled: !canEdit }} />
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
          <LinkPreviewCards links={found} folder={folder} services={services} canEdit={canEdit} onToggle={toggle} onRelinked={relinked} onNew={addLink} searching={searching} single={!!source} closed={canEdit ? closedGroups : undefined} onFlip={canEdit ? flipGroup : undefined} />
          {foundHidden.length > 0 && (
            <Tray className="mt-space-sm">
              <div className="flex min-h-control-md items-center gap-1 pl-space-sm pr-space-xs text-sm font-semibold"><EyeSlash className="size-4 shrink-0 text-muted-foreground" />Hidden</div>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,16rem),1fr))] gap-space-sm">
                {foundHidden.map(link => (
                  <LinkPreviewCard key={JSON.stringify([folder, link.href])} link={link} folder={folder} services={services} hidden canEdit={canEdit} onToggle={() => toggle(link.href)} onRelinked={relinked} />
                ))}
              </div>
              <Button variant="ghost-quiet" disabled={!canEdit} className="justify-start gap-2 px-3 text-sm font-normal" onClick={() => unhide(foundHidden.map(link => link.href))}>
                <Eye /> Show {foundHidden.length === 1 ? 'this link' : `these ${foundHidden.length} links`}
              </Button>
            </Tray>
          )}
          {searching && !found.length && !foundHidden.length && <EmptyMessage emoji={EMPTY.found}>No links found</EmptyMessage>}
          {missing > 0 && <EmptyMessage size="sm">Some notes are still loading or unavailable on this device.</EmptyMessage>}
          {!missing && !visible.length && (
            <EmptyBox emoji={EMPTY.webLinks} action={addLink && <Button variant="secondary" onClick={() => addLink()}><Plus />Add link</Button>}>
              {links.length ? 'All links are hidden' : 'No website links found'}
            </EmptyBox>
          )}
        </div>
      )}</WidgetFrame>
      {adding && <AddLinkSheet services={services} folder={folder} file={source} links={links} url={adding.url} target={adding.target} onClose={() => setAdding(null)} />}
      {picking && <SourceSheet services={services} onPick={pick} onClose={() => setPicking(false)} />}
      {showHidden && (
        <BottomSheet title="Hidden links" wide onClose={() => setShowHidden(false)}>
          <LinkPreviewCards links={hiddenLinks} folder={folder} services={services} canEdit={canEdit} hidden onToggle={toggle} onRelinked={relinked} />
          {missing > 0 && <EmptyMessage size="sm">Some notes are still loading or unavailable on this device.</EmptyMessage>}
          {!missing && !hiddenLinks.length && <EmptyMessage emoji={EMPTY.list}>No hidden links</EmptyMessage>}
        </BottomSheet>
      )}
    </>
  )
}

// One accordion per subfolder (its path below the selected folder), and in it a tray per note, like a board's column: its
// name with a ▸, its cards, then Show more and New link (`TrayFooter`; `onNew`: not in Hidden links or while searching).
// Both close with their ▸ (`closed` and `onFlip`: kept in the widget's settings; Hidden links and a read-only view keep it
// only while open) and stay open while searching
function LinkPreviewCards({ links, folder, services, canEdit, hidden = false, onToggle, onRelinked, onNew, searching = false, single = false, closed: kept, onFlip }) {
  const [localClosed, setClosed] = useState(() => new Set())
  const closed = kept ?? localClosed
  const [expanded, setExpanded] = useState(() => new Set()) // notes showing all their cards
  if (!links.length) return null
  const flip = key => onFlip ? onFlip(key) : setClosed(prev => { const next = new Set(prev); if (!next.delete(key)) next.add(key); return next })
  const notes = files => files.map(({ file, links }) => {
    const all = searching || expanded.has(file) || links.length <= SHOWN
    return (
      <Tray key={file}>
        {!single && <div className="flex items-center gap-space-xs">
        <button
          type="button" aria-expanded={searching || !closed.has(`f:${file}`)} onClick={() => flip(`f:${file}`)}
          className="flex min-h-control-md min-w-0 flex-1 items-center gap-1 rounded-sm pl-space-xs pr-space-xs text-left outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          <CaretRight className={cn('size-4 shrink-0 text-muted-foreground transition-transform', (searching || !closed.has(`f:${file}`)) && 'rotate-90')} />
          <span className="min-w-0 flex-1 truncate text-sm font-semibold">{file.split('/').pop().replace(/\.md$/, '')}</span>
        </button>
        <ItemMenu item={fileItem(`${folder ? folder + '/' : ''}${file}`)} inList label={`Actions for ${file.split('/').pop()}`} />
        </div>}
        {(single || searching || !closed.has(`f:${file}`)) && (
          <>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,16rem),1fr))] gap-space-sm">
              {(all ? links : links.slice(0, SHOWN)).map(link => (
                <LinkPreviewCard
                  key={JSON.stringify([folder, link.href])}
                  link={link}
                  folder={folder}
                  services={services}
                  hidden={hidden}
                  canEdit={canEdit}
                  onToggle={() => onToggle(link.href)}
                  onRelinked={onRelinked}
                />
              ))}
            </div>
            <TrayFooter
              more={all ? 0 : links.length - SHOWN} onShowMore={() => setExpanded(prev => new Set(prev).add(file))}
              newLabel="New link" onNew={onNew && !searching ? () => onNew({ target: { kind: 'file', path: `${folder ? folder + '/' : ''}${file}` } }) : undefined}
            />
          </>
        )}
      </Tray>
    )
  })
  return (
    <div className="flex flex-col gap-space-sm">
      {groupLinks(links).map(({ group, files }) => group
        ? <Group key={group} title={group.split('/').join(' / ')} open={searching || !closed.has(`d:${group}`)} onToggle={() => flip(`d:${group}`)}>{notes(files)}</Group>
        : <div key="" className="flex flex-col gap-space-sm">{notes(files)}</div>)}
    </div>
  )
}

// An accordion: its bold title with a ▸ on the left (▾ while open), what it holds under it. Custom: the app has no accordion and shadcn's needs a package we don't have
function Group({ title, open, onToggle, children }) {
  return (
    <div>
      <button
        type="button" aria-expanded={open} onClick={onToggle}
        className="flex min-h-control w-full items-center gap-space-xs rounded-sm text-left outline-none hover:text-muted-foreground focus-visible:ring-1 focus-visible:ring-ring"
      >
        <CaretRight className={cn('size-4 shrink-0 text-muted-foreground transition-transform', open && 'rotate-90')} />
        <span className={'min-w-0 truncate text-base font-semibold'}>{title}</span>
      </button>
      {open && <div className="flex flex-col gap-space-sm pb-space-xs">{children}</div>}
    </div>
  )
}
