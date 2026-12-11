import { useMemo, useState } from 'react'
import { Eye, EyeSlash, FolderOpen } from '@phosphor-icons/react'
import { EMPTY, EmptyMessage } from '@/components/EmptyState.jsx'
import FolderSheet from '@/components/FolderSheet.jsx'
import WidgetFrame from '@/components/WidgetFrame.jsx'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu.jsx'
import CollectionCard from './CollectionCard.jsx'
import { collectionLinks, collectionsPath, parseCollection, writeCollection } from './collections.js'

export default function CollectionsWidget({ id, services, onRemove }) {
  const { config, entries, notes } = services
  const file = config.read(collectionsPath(id))
  const settings = parseCollection(file.text)
  const folder = settings?.folder
  const { links, missing } = useMemo(() => folder === undefined
    ? { links: [], missing: 0 }
    : collectionLinks(folder, entries, notes), [folder, entries, notes])
  const [picking, setPicking] = useState(false)
  const [showHidden, setShowHidden] = useState(false)
  const canEdit = services.canEdit && !!settings
  const hidden = new Set(settings?.hidden)
  const visible = links.filter(link => showHidden || !hidden.has(link.href))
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
        title="Collection"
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
            {(showHidden || links.some(link => hidden.has(link.href))) && (
              <DropdownMenuItem onSelect={() => setShowHidden(value => !value)}>
                {showHidden ? <EyeSlash /> : <Eye />}{showHidden ? 'Hide hidden links' : 'Show hidden links'}
              </DropdownMenuItem>
            )}
          </>
        }
      >{() => (
        <>
          {visible.length > 0 && (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,16rem),1fr))] gap-space-sm">
              {visible.map(link => (
                <CollectionCard
                  key={JSON.stringify([folder, link.href])}
                  link={link}
                  folder={folder}
                  services={services}
                  hidden={hidden.has(link.href)}
                  canEdit={canEdit}
                  onToggle={() => toggle(link.href)}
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

    </>
  )
}
