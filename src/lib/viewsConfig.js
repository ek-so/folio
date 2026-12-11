// The views in the navigation (Home and the ones added in Edit views) live
// in the repo, like Obsidian's config folder: `.folio/views.json`,
// { "views": [{ "id", "name", "icon" (an emoji, optional), "widgets": [{ "id", "type", "name" (optional: its own
// name, else its kind's) }] }] }. A repo without the file has Home alone.
// A view's widgets show on it, in order (an old "note" widget, the Notes widget, reads as "pinned", its new name); each kind is in src/widgets/ and keeps its own settings
// (a board: .folio/boards/<id>.json). A kind this version doesn't know is kept as it is.
// The file is a normal local change, committed by Sync; it never shows in
// File manager, the folder tree or Search (`isConfigPath`).

import { leadingEmoji } from './icons.js'

export const VIEWS_PATH = '.folio/views.json'
export const DEFAULT_VIEWS = [{ id: 'home', name: 'Home' }]

// Ids that belong to other pages
const RESERVED = ['files', 'graph', 'settings', 'links', 'docs'] // 'settings' was a page: kept out of view ids still

export const COLLECTION_PREVIEWS_DIR = '.folio/collection-previews'
export const isCollectionPreview = path => path.startsWith(COLLECTION_PREVIEWS_DIR + '/')

export const isConfigPath = path => path === '.folio' || path.startsWith('.folio/')

// The views a file's text holds: the default for no file (undefined), null for
// text that can't be read as views (shown as the default, but never saved over)
export function parseViews(text) {
  if (text === undefined) return DEFAULT_VIEWS
  try {
    const list = JSON.parse(text)?.views
    if (!Array.isArray(list)) return null
    const seen = new Set(RESERVED)
    const views = []
    for (const v of list) {
      if (typeof v?.id !== 'string' || typeof v?.name !== 'string' || seen.has(v.id)) continue
      seen.add(v.id)
      const widgets = Array.isArray(v.widgets)
        ? v.widgets.filter(w => typeof w?.id === 'string' && typeof w.type === 'string').map(w => ({ id: w.id, type: w.type === 'note' ? 'pinned' : w.type, ...(typeof w.name === 'string' && w.name.trim() && { name: w.name.trim() }) }))
        : []
      views.push({ id: v.id, name: v.name, ...(typeof v.icon === 'string' && { icon: v.icon }), ...(widgets.length && { widgets }) })
    }
    return views
  } catch {
    return null
  }
}

export const serializeViews = views => JSON.stringify({ views }, null, 2) + '\n'

const newId = (views, letter = 'v') => {
  const used = new Set([...views.flatMap(v => [v.id, ...(v.widgets ?? []).map(w => w.id)]), ...RESERVED])
  let id
  do id = letter + Math.random().toString(36).slice(2, 8)
  while (used.has(id))
  return id
}

// `views` with one more at the end, and its id; it can have no name (shown as a light Untitled), and an emoji `icon`
// picked when it's created (none: the default icon). Names have no length limit: the interface cuts what doesn't fit.
export function addView(views, name = '', icon = '') {
  const id = newId(views)
  return { views: [...views, { id, name: name.trim(), ...(icon && { icon }) }], id }
}

// Renaming keeps the emoji the old name started with as its icon, so it doesn't vanish with the name
export const renameView = (views, id, name) => views.map(v => v.id !== id ? v : {
  ...v, name: name.trim(), ...(v.icon === undefined && leadingEmoji(v.name) && { icon: leadingEmoji(v.name) }),
})

// `views` with `emoji` as the icon of view `id`; '' takes it out, or, when its name starts with an emoji, says "none"
export const setViewIcon = (views, id, emoji) => views.map(v => {
  if (v.id !== id) return v
  const rest = Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'icon'))
  return emoji || leadingEmoji(v.name) ? { ...rest, icon: emoji } : rest
})

export const removeView = (views, id) => views.filter(v => v.id !== id)

// `views` with the view at index `from` moved to index `to`
export function moveView(views, from, to) {
  const next = [...views]
  next.splice(to, 0, ...next.splice(from, 1))
  return next
}

// `views` with a new widget of `type` at the end of view `viewId`, and its id
export function addWidget(views, viewId, type) {
  const id = newId(views, 'w')
  return { views: views.map(v => v.id === viewId ? { ...v, widgets: [...(v.widgets ?? []), { id, type }] } : v), id }
}

export const removeWidget = (views, viewId, widgetId) => views.map(v => {
  if (v.id !== viewId) return v
  const widgets = (v.widgets ?? []).filter(w => w.id !== widgetId)
  if (widgets.length) return { ...v, widgets }
  return Object.fromEntries(Object.entries(v).filter(([key]) => key !== 'widgets')) // the last one gone: no empty list, the rest (its icon too) kept
})

// `views` with view `from`'s widget `widgetId` moved to the end of view `to`, as it is (its id, so its settings, and its
// name); the same `views` when either isn't there
export function moveWidgetTo(views, from, widgetId, to) {
  const widget = views.find(v => v.id === from)?.widgets?.find(w => w.id === widgetId)
  if (!widget || from === to || !views.some(v => v.id === to)) return views
  return removeWidget(views, from, widgetId).map(v => v.id === to ? { ...v, widgets: [...(v.widgets ?? []), widget] } : v)
}

// `views` with view `viewId`'s widget `widgetId` named `name` (empty: its kind's name again)
export const renameWidget = (views, viewId, widgetId, name) => views.map(v => v.id !== viewId ? v : {
  ...v, widgets: (v.widgets ?? []).map(w => w.id !== widgetId ? w : name.trim() ? { ...w, name: name.trim() } : { id: w.id, type: w.type }),
})

// `views` with view `viewId`'s widget at index `from` moved to index `to`
export function moveWidget(views, viewId, from, to) {
  return views.map(v => {
    if (v.id !== viewId || !v.widgets) return v
    const widgets = [...v.widgets]
    widgets.splice(to, 0, ...widgets.splice(from, 1))
    return { ...v, widgets }
  })
}
