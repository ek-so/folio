// The app's settings files (`.folio/*.json`) changed both on this device and on GitHub, merged by what they hold instead
// of line by line (lib/merge.js), so the file always stays readable:
//   Objects key by key, lists item by item (an item with an `id` or a `path` is known by it); what changed on one side
//   only takes that change, what was added on both is all there.
//   One value changed on both sides keeps this device's. Removed on one side and changed on the other: the changed one stays.
import { mergeLines } from './merge.js'

const isMap = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v)
// A value that only makes sense whole, though it's an object: a table's sort, a day
const isWhole = v => (typeof v.col === 'string' && typeof v.dir === 'string') || (Number.isInteger(v.year) && Number.isInteger(v.day))
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const idOf = item => String(item?.id ?? item?.path ?? JSON.stringify(item))
const byId = list => new Map(list.map(item => [idOf(item), item]))
const byKey = map => new Map(Object.entries(map))

// Each of `names` with its merged value, as [name, value] (`base`, `local`, `remote`: Maps); the removed ones left out
const mergeEach = (names, base, local, remote, clash) => [...new Set(names)]
  .map(name => [name, mergeValue(base.get(name), local.get(name), remote.get(name), clash)])
  .filter(([, value]) => value !== undefined)

// undefined: not there on that side
function mergeValue(base, local, remote, clash) {
  if (same(local, remote) || same(remote, base)) return local
  if (same(local, base)) return remote
  if (local === undefined || remote === undefined) return local ?? remote
  if (isMap(local) && isMap(remote) && !isWhole(local) && !isWhole(remote)) {
    const [b, l, r] = [isMap(base) ? base : {}, local, remote].map(byKey)
    return Object.fromEntries(mergeEach([...l.keys(), ...r.keys()], b, l, r, clash))
  }
  if (Array.isArray(local) && Array.isArray(remote)) {
    const [b, l, r] = [Array.isArray(base) ? base : [], local, remote].map(byId)
    const order = mergeLines([...b.keys()], [...l.keys()], [...r.keys()])
    // The ones that order lacks: removed on one side, but maybe changed on the other
    return mergeEach([...order, ...l.keys(), ...r.keys()], b, l, r, clash).map(([, item]) => item)
  }
  clash()
  return local
}

// Merged views (.folio/views.json) with each widget on one view: one moved to another view on one side and changed on the
// other is in both by then. It stays where it was moved to (this device's place when both moved it), with both sides' changes
function inOneView(merged, base, local, remote) {
  if (![merged, local, remote].every(data => Array.isArray(data?.views))) return merged
  const widgets = view => Array.isArray(view?.widgets) ? view.widgets : []
  const find = (data, id) => {
    const view = (Array.isArray(data?.views) ? data.views : []).find(v => widgets(v).some(w => w?.id === id))
    return { view: view?.id, widget: widgets(view).find(w => w?.id === id) }
  }
  const ids = merged.views.flatMap(v => widgets(v).map(w => w?.id))
  let { views } = merged
  for (const id of new Set(ids.filter((id, i) => id !== undefined && ids.indexOf(id) !== i))) {
    const [b, l, r] = [base, local, remote].map(data => find(data, id))
    const place = l.view !== undefined && l.view !== b.view ? l.view : r.view ?? l.view
    const widget = mergeValue(b.widget, l.widget, r.widget, () => {})
    views = views.map(v => widgets(v).some(w => w?.id === id)
      ? { ...v, widgets: widgets(v).flatMap(w => w?.id !== id ? [w] : v.id === place ? [widget] : []) } : v)
  }
  return { ...merged, views }
}

const parsed = text => { try { return JSON.parse(text) } catch { return undefined } }

// `base` changed into `local` (this device) and into `remote` (GitHub), the files' texts, as `mergeText` gives them:
// { text, clashed }. One that can't be read gives way to the other
export function mergeSettings(base, local, remote) {
  const [b, l, r] = [base, local, remote].map(parsed)
  if (l === undefined || r === undefined) return { text: l === undefined && r !== undefined ? remote : local, clashed: true }
  let clashed = false
  const merged = mergeValue(b, l, r, () => { clashed = true })
  return { text: JSON.stringify(inOneView(merged, b, l, r), null, 2) + '\n', clashed }
}
