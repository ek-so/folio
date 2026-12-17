import { useMemo, useState } from 'react'
import { EyeSlash, FolderOpen } from '@phosphor-icons/react'
import BottomSheet from '@/components/BottomSheet.jsx'
import { EMPTY, EmptyMessage } from '@/components/EmptyState.jsx'
import FolderSheet from '@/components/FolderSheet.jsx'
import WidgetFrame from '@/components/WidgetFrame.jsx'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu.jsx'
import LinkPreviewCard from './LinkPreviewCard.jsx'
import { SectionTitle } from '@/components/ui/section-title.jsx'
import { collectionLinks, collectionsPath, groupLinks, parseCollection, writeCollection } from './linksCollection.js'

export default function LinksCollectionWidget({ id, services, onRemove }) {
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
  const visible = links.filter(link => !hidden.has(link.href))
  const hiddenLinks = links.filter(link => hidden.has(link.href))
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
        title="Links collection"
        subtitle={settings ? folder || services.repoName : undefined}
        noun="links collection widget"
        onRemove={onRemove}
        canEdit={services.canEdit}
        ready={file.ready}
        readable={!!settings}
        folder={folder ? { name: folder, missing: !services.folders.includes(folder), folders, sheetTitle: 'Select folder', onPick: pick } : undefined}
        menu={
          <>
            <DropdownMenuItem disabled={!canEdit} onSelect={() => setPicking(true)}><FolderOpen /> Select folder…</DropdownMenuItem>
            <DropdownMenuItem disabled={!settings} onSelect={() => setShowHidden(true)}>
              <EyeSlash /> Hidden links
            </DropdownMenuItem>
          </>
        }
      >{() => (
        <>
          <LinkPreviewCards links={visible} folder={folder} services={services} canEdit={canEdit} onToggle={toggle} />
          {missing > 0 && <EmptyMessage size="sm">Some notes are still loading or unavailable on this device.</EmptyMessage>}
          {!missing && !visible.length && (
            <EmptyMessage emoji={EMPTY.list}>{links.length ? 'All links are hidden' : 'No website links found'}</EmptyMessage>
          )}
        </>
      )}</WidgetFrame>
      {picking && <FolderSheet title="Select folder" folders={folders} onPick={pick} onClose={() => setPicking(false)} />}
      {showHidden && (
        <BottomSheet title="Hidden links" wide onClose={() => setShowHidden(false)}>
          <LinkPreviewCards links={hiddenLinks} folder={folder} services={services} canEdit={canEdit} hidden onToggle={toggle} />
          {missing > 0 && <EmptyMessage size="sm">Some notes are still loading or unavailable on this device.</EmptyMessage>}
          {!missing && !hiddenLinks.length && <EmptyMessage emoji={EMPTY.list}>No hidden links</EmptyMessage>}
        </BottomSheet>
      )}
    </>
  )
}

// Under a small title per subfolder (its path below the selected folder), and under it one per note (its name), nested
function LinkPreviewCards({ links, folder, services, canEdit, hidden = false, onToggle }) {
  if (!links.length) return null
  return (
    <div className="flex flex-col gap-space-sm">
      {groupLinks(links).map(({ group, files }) => (
        <section key={group}>
          {group && <SectionTitle className="pl-0">{group.split('/').join(' / ')}</SectionTitle>}
          <div className={group ? 'flex flex-col gap-space-sm border-l pl-space-sm' : 'flex flex-col gap-space-sm'}>
            {files.map(({ file, links }) => (
              <div key={file}>
                <SectionTitle className="pl-0">{file.split('/').pop().replace(/\.md$/, '')}</SectionTitle>
                <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,16rem),1fr))] gap-space-sm">
                  {links.map(link => (
                    <LinkPreviewCard
                      key={JSON.stringify([folder, link.href])}
                      link={link}
                      folder={folder}
                      services={services}
                      hidden={hidden}
                      canEdit={canEdit}
                      onToggle={() => onToggle(link.href)}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
