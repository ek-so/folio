import { useState } from 'react'
import Later from './Later.jsx'
import { Plus, Trash } from '@phosphor-icons/react'
import PageLayout from './PageLayout.jsx'
import Surface from './Surface.jsx'
import ConfirmModal from './ConfirmModal.jsx'
import TitleBar from './TitleBar.jsx'
import EditListModal from './EditListModal.jsx'
import { Button } from './ui/button.jsx'
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from './ui/dropdown-menu.jsx'
import { WIDGET_TYPES, widgetType, widgetTitle } from '../widgets/index.js'
import ViewMenu from './ViewMenu.jsx'
import RenameModal from './RenameModal.jsx'
import { WidgetContext } from './WidgetFrame.jsx'
import Loading from './Loading.jsx'
import { useReadOnly } from '../hooks/useRoles.js'
import { EmptyMessage, EMPTY } from './EmptyState.jsx'

// A view (Home…, `view`: its page): its title bar with + (Add widget: every kind in widgets/index.js) and ⋯
// (`ViewMenu`, as in the navigation, with App's `viewActions`), over its widgets ({ id, type }), stacked full width (a dashboard),
// and Add widget under them. Each widget is its kind's own component, given the app's `services`;
// `onAdd(type)`, `onRemove(id)` (always confirmed first: a widget's own Remove asks here),
// `onMove(from, to)` (Edit widgets: order and remove them in one sheet), `onRenameWidget(id, name)` (a widget's Rename, its
// own name; empty: its kind's again), `onMoveWidget(id, viewId)` (a widget's Move to view: `views`, every view's page). Its
// ⋯'s Edit widgets opens its own sheet.
// Until the settings are read (`services.canEdit` false) nothing can be added.
// A reader (lib/roles.js) sees the widgets only: no Add widget.
// `error`: why the views can't be changed (shown on top), or null. `waiting`: the views aren't read yet: 'loading' (skeleton
// rows in place of the widgets) or 'offline' (not on this device yet), else null.
export default function ViewPage({ page, view, viewActions, widgets = [], error, waiting, services, views = [], onAdd, onRemove, onMove, onRenameWidget, onMoveWidget }) {
  const { canEdit } = services
  const readOnly = useReadOnly()
  const [removing, setRemoving] = useState(null) // the widget whose Remove is being confirmed
  const [editing, setEditing] = useState(false) // Edit widgets is open
  const [renaming, setRenaming] = useState(null) // the widget being renamed
  const kinds = WIDGET_TYPES.map(t => <DropdownMenuItem key={t.type} onSelect={() => onAdd(t.type)}><t.icon /> {t.label}</DropdownMenuItem>)
  // Add widget: a menu of every kind, from `trigger`
  const addMenu = (trigger, align = 'end') => !readOnly && (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
      <DropdownMenuContent align={align} onCloseAutoFocus={e => e.preventDefault()}>{kinds}</DropdownMenuContent>
    </DropdownMenu>
  )
  return (
    <PageLayout>
      <Surface wide title={
        <TitleBar page={page}>
          {view && <ViewMenu view={view} actions={{ ...viewActions, onEditWidgets: () => setEditing(true) }} />}
          {addMenu(<Button size="icon" aria-label="Add widget" tooltip="Add widget" disabled={!canEdit} className="shrink-0"><Plus /></Button>)}
        </TitleBar>
      }>
        <div className="flex min-h-0 flex-1 flex-col gap-widget-mobile overflow-y-auto p-space md:gap-widget">
          {error && <p className="text-center text-sm text-destructive-ink">{error}</p>}
          {waiting === 'loading' ? (
            <Loading className="p-0" />
          ) : waiting === 'offline' ? (
            <EmptyMessage size="lg">This view isn't saved on this device yet. Connect to the internet to see it.</EmptyMessage>
          ) : widgets.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-space py-12">
              <EmptyMessage emoji={EMPTY.folder} className="py-0">Nothing on this view yet.</EmptyMessage>
              {addMenu(<Button variant="secondary" disabled={!canEdit}><Plus /> Add widget</Button>, 'center')}
            </div>
          ) : <>
            {widgets.map(w => {
              const type = widgetType(w.type)
              return type
                ? (
                  <WidgetContext.Provider key={w.id} value={{ icon: <type.icon aria-hidden className="size-4" />, name: w.name, onRename: canEdit ? () => setRenaming(w) : null, views: views.filter(v => v.id !== page), onMoveTo: canEdit ? viewId => onMoveWidget(w.id, viewId) : null }}>
                    {/* Its code loads after the first screen (lib/later.js): shapes like cards meanwhile */}
                    <Later fallback={<Loading kind="cards" rows={3} />}>
                      <type.Widget id={w.id} services={services} onRemove={() => setRemoving(w)} />
                    </Later>
                  </WidgetContext.Provider>
                )
                : <UnknownWidget key={w.id} type={w.type} canEdit={canEdit} onRemove={() => setRemoving(w)} />
            })}
            <div className="flex shrink-0 justify-center">
              {addMenu(<Button variant="secondary" disabled={!canEdit}><Plus /> Add widget</Button>, 'center')}
            </div>
          </>}
        </div>
      </Surface>
      {editing && (
        <EditListModal
          title="Edit widgets"
          description="Drag them into the order they show on this view."
          items={widgets.map(w => {
            const type = widgetType(w.type)
            return { id: w.id, type: w.type, icon: type ? <type.icon /> : null, title: type ? widgetTitle(w, services) : w.type }
          })}
          onMove={onMove}
          onRemove={setRemoving}
          empty={{ emoji: EMPTY.folder, text: 'No widgets on this view yet.' }}
          onClose={() => setEditing(false)}
        />
      )}
      {renaming && (
        <RenameModal
          kind="widget"
          placeholder={widgetTitle({ ...renaming, name: undefined }, services)}
          item={{ name: widgetTitle(renaming, services), type: 'dir' }}
          onRename={name => { onRenameWidget(renaming.id, name); setRenaming(null); return null }}
          onClose={() => setRenaming(null)}
        />
      )}
      {removing && (
        <ConfirmModal
          title={`Remove this ${widgetType(removing.type) ? `${widgetType(removing.type).label.toLowerCase()} widget` : 'widget'}?`}
          description="Its settings are removed from this view. The files it shows stay as they are."
          confirm="Remove"
          onConfirm={() => { onRemove(removing.id); setRemoving(null) }}
          onClose={() => setRemoving(null)}
        />
      )}
    </PageLayout>
  )
}

// A widget of a kind this version doesn't know (added by a newer one): kept, and it can be removed
function UnknownWidget({ type, canEdit, onRemove }) {
  return (
    <section className="flex items-center gap-space-sm rounded-lg border border-border p-space-sm">
      <p className="min-w-0 flex-1 px-space-xs text-sm text-muted-foreground">This widget (“{type}”) needs a newer version of Folio.</p>
      {!useReadOnly() && <Button variant="ghost-destructive" size="icon" aria-label="Remove widget" tooltip="Remove widget" disabled={!canEdit} onClick={onRemove}><Trash /></Button>}
    </section>
  )
}
