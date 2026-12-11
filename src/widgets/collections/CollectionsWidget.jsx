import { useMemo, useState } from 'react'
import { Eye, EyeSlash, FolderOpen, Link } from '@phosphor-icons/react'
import BottomSheet from '@/components/BottomSheet.jsx'
import { EMPTY, EmptyMessage } from '@/components/EmptyState.jsx'
import FolderSheet from '@/components/FolderSheet.jsx'
import WidgetFrame from '@/components/WidgetFrame.jsx'
import { Button } from '@/components/ui/button.jsx'
import { CardTile } from '@/components/ui/card-tile.jsx'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu.jsx'
import { ListBox, ListRow } from '@/components/ui/list-row.jsx'
import { collectionLinks, collectionsPath, parseCollection, writeCollection } from './collections.js'

const openLink = href => window.open(href, '_blank', 'noopener,noreferrer')

export default function CollectionsWidget({ id, services, onRemove }) {
  const { config, entries, notes } = services
  const file = config.read(collectionsPath(id))
  const settings = parseCollection(file.text)
  const folder = settings?.folder
  const { links, missing } = useMemo(() => folder === undefined
    ? { links: [], missing: 0 }
    : collectionLinks(folder, entries, notes), [folder, entries, notes])
  const [picking, setPicking] = useState(false)
  const [editing, setEditing] = useState(false)
  const canEdit = services.canEdit && !!settings
  const hidden = new Set(settings?.hidden)
  const visible = links.filter(link => !hidden.has(link.href))
  const folders = ['', ...services.folders]
  const pick = folder => {
    services.update(writeCollection(config, id, { ...settings, folder }))
    return null
  }
  const toggle = href => services.update(ch => {
    const current = parseCollection(config.readIn(ch, collectionsPath(id)))
    if (!current) return ch
    const hidden = new Set(current.hidden)
    if (!hidden.delete(href)) hidden.add(href)
    return writeCollection(config, id, { ...current, hidden: [...hidden] })(ch)
  })

  return (
    <>
      <WidgetFrame
        title="Collections"
        subtitle={settings ? folder || services.repoName : undefined}
        noun="collection widget"
        onRemove={onRemove}
        canEdit={services.canEdit}
        ready={file.ready}
        readable={!!settings}
        folder={folder ? { name: folder, missing: !services.folders.includes(folder), folders, sheetTitle: 'Select folder', onPick: pick } : undefined}
        menu={
          <>
            <DropdownMenuItem disabled={!canEdit} onSelect={() => setPicking(true)}><FolderOpen /> Select folder…</DropdownMenuItem>
            <DropdownMenuItem disabled={!canEdit || !links.length} onSelect={() => setEditing(true)}><Eye /> Edit visibility…</DropdownMenuItem>
          </>
        }
      >{() => (
        <>
          {visible.length > 0 && (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,16rem),1fr))] gap-space-sm">
              {visible.map(({ href, label, hostname }) => (
                <CardTile
                  key={href}
                  icon={<Link />}
                  title={<>{label}<span className="block truncate text-xs text-muted-foreground">{hostname}</span></>}
                  tooltip={href}
                  onClick={() => openLink(href)}
                />
              ))}
            </div>
          )}
          {missing > 0 && <EmptyMessage size="sm">Some notes are still loading or unavailable on this device.</EmptyMessage>}
          {!missing && !visible.length && (
            <EmptyMessage emoji={EMPTY.list}>{links.length ? 'All links are hidden' : 'No website links found'}</EmptyMessage>
          )}
        </>
      )}</WidgetFrame>
      {picking && <FolderSheet title="Select folder" folders={folders} onPick={pick} onClose={() => setPicking(false)} />}
      {editing && (
        <BottomSheet title="Edit visibility" onClose={() => setEditing(false)}>
          <ListBox fill>
            {links.map(({ href, label }) => {
              const isHidden = hidden.has(href)
              return (
                <li key={href}>
                  <ListRow
                    icon={<Link />}
                    title={label}
                    description={href}
                    onClick={() => openLink(href)}
                    dimmed={isHidden}
                    trailing={
                      <Button variant="ghost" size="md" disabled={!canEdit} onClick={() => toggle(href)} aria-label={`${isHidden ? 'Show' : 'Hide'} ${label}`}>
                        {isHidden ? <Eye /> : <EyeSlash />}{isHidden ? 'Show' : 'Hide'}
                      </Button>
                    }
                  />
                </li>
              )
            })}
          </ListBox>
        </BottomSheet>
      )}
    </>
  )
}
