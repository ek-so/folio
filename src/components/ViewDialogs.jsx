import DeleteModal from './DeleteModal.jsx'
import EditListModal from './EditListModal.jsx'
import EmojiPicker from './EmojiPicker.jsx'
import { EMPTY } from './EmptyState.jsx'
import NewFileModal from './NewFileModal.jsx'
import PageIcon from './PageIcon.jsx'
import PageTitle from './PageTitle.jsx'
import RenameModal from './RenameModal.jsx'
import { addView, moveView, renameView } from '../lib/viewsConfig.js'

// What changes the views: Edit views (`editing`, `onEditing`), and New view, Rename and Delete. `open`: the one of those three
// that's open ({ kind: 'new' } or { kind: 'rename' | 'delete', view }) or null, changed by `onOpen`; Delete opens over Edit views.
// `onSave(views)`, `onIcon(page, emoji)`, `onDelete(id)`; `onShow(id)` goes to a view just made
export default function ViewDialogs({ open, onOpen, editing, onEditing, pages, views, onSave, onIcon, onDelete, onShow }) {
  const close = () => onOpen(null)
  return (
    <>
      {open?.kind === 'new' && (
        <NewFileModal
          kind="view"
          onCreate={(name, title, date, emoji) => {
            const added = addView(views, name, emoji)
            onSave(added.views)
            close()
            onShow(added.id)
            return null
          }}
          onClose={close}
        />
      )}

      {editing && (
        <EditListModal
          title="Edit views"
          description="Drag them into order. Removing a view removes its widgets; the notes stay."
          items={pages.filter(p => p.view).map(p => ({ id: p.id, icon: <span onPointerDown={e => e.stopPropagation()}><EmojiPicker emoji={p.emoji} label={`Emoji of ${p.title}`} fallback={<PageIcon page={p} />} onChange={emoji => onIcon(p, emoji)} className="size-control-md" /></span>, title: <PageTitle page={p} />, label: p.title, view: p }))}
          onMove={(from, to) => onSave(moveView(views, from, to))}
          onRemove={item => onOpen({ kind: 'delete', view: item.view })}
          empty={{ emoji: EMPTY.list, text: 'No views' }}
          onClose={() => onEditing(false)}
        />
      )}

      {open?.kind === 'rename' && (
        <RenameModal
          kind="view"
          item={{ name: open.view.untitled ? '' : open.view.title, type: 'dir' }}
          onRename={name => {
            if (!name.trim()) return 'Enter a name.'
            onSave(renameView(views, open.view.id, name))
            close()
            return null
          }}
          onClose={close}
        />
      )}

      {open?.kind === 'delete' && (
        <DeleteModal
          kind="view"
          item={{ name: open.view.title, type: 'dir' }}
          onDelete={() => { onDelete(open.view.id); close() }}
          onClose={close}
        />
      )}
    </>
  )
}
