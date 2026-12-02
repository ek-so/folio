// Sorting cards by a note's property, as a planner's day and a board's columns do: the sort is "property:<key>"
export const PROPERTY_SORT = 'property:'

// The key a sort names, or null when it isn't a property sort
export const sortKey = sort => sort.startsWith(PROPERTY_SORT) && sort.length > PROPERTY_SORT.length ? sort.slice(PROPERTY_SORT.length) : null

// The text a card is sorted by: its value (a list's values joined), '' when it has none
export const sortValue = value => Array.isArray(value) ? value.join(', ') : typeof value === 'string' ? value.trim() : ''

// Compares two sort values: ones without a value last, numbers as numbers (2 before 10), then by name
export const byValue = (a, b) => (!a - !b) || a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })

// The same, with the values in `order` first, in that order (the user's own: high, medium, low); the others after them, as byValue
export function byOrder(order) {
  const rank = v => { const i = order.indexOf(v); return i < 0 ? order.length : i }
  return (a, b) => (!a - !b) || rank(a) - rank(b) || byValue(a, b)
}

// `values` with the ones in `order` first, in that order, then the rest as they are
export const inOrder = (values, order = []) => [...order.filter(v => values.includes(v)), ...values.filter(v => !order.includes(v))]

// `layout` with the values of `key` ordered as `values` (the Edit values dialog): its sort by `key` follows; an empty list drops the order
export function orderedValues(layout, key, values) {
  const rest = Object.fromEntries(Object.entries(layout.valueOrder ?? {}).filter(([k]) => k !== key))
  return { ...layout, valueOrder: values.length ? { ...rest, [key]: values } : rest }
}

// `layout` after its notes' value `from` of `key` was renamed `to` (in the order, at the same place), or removed (`to` null)
export function renamedValue(layout, key, from, to) {
  const order = layout.valueOrder?.[key]
  if (!order?.includes(from)) return layout
  return orderedValues(layout, key, order.map(v => v === from ? to : v).filter((v, i, all) => v !== null && all.indexOf(v) === i))
}

// `layout` after its notes' property `from` was renamed `to` (`to` null: removed): its value order follows
export function renamedValueOrder(layout, from, to) {
  const { [from]: order, ...rest } = layout.valueOrder ?? {}
  return order ? { ...layout, valueOrder: to === null ? rest : { ...rest, [to]: order } } : layout
}

export function readValueOrder(order) {
  return Object.fromEntries(Object.entries(order ?? {}).filter(([, values]) => Array.isArray(values))
    .map(([key, values]) => [key, [...new Set(values.filter(value => typeof value === 'string'))]]))
}

const FOLDER_ORDERS = '.folio/property-order.json'

function readFolderOrders(text) {
  if (text === undefined) return {}
  if (typeof text !== 'string') return null
  try {
    const parsed = JSON.parse(text)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null
  } catch {
    return null
  }
}

// A display preference for notes that do not inherit order from a widget.
export function folderPropertyScope(path, config, update) {
  const folder = path.slice(0, path.lastIndexOf('/') + 1)
  const file = config.read(FOLDER_ORDERS)
  const orders = file.ready ? readFolderOrders(file.text) : null
  const transform = edit => ch => {
    const current = readFolderOrders(config.readIn(ch, FOLDER_ORDERS))
    if (!current) return ch
    const before = { valueOrder: readValueOrder(Object.hasOwn(current, folder) ? current[folder] : undefined) }
    const next = edit(before)
    return next === before ? ch : config.write(FOLDER_ORDERS, JSON.stringify({ ...current, [folder]: next.valueOrder }, null, 2) + '\n')(ch)
  }
  return {
    name: 'this folder',
    includes: other => other.startsWith(folder) && !other.slice(folder.length).includes('/'),
    valueOrder: readValueOrder(orders?.[folder]),
    reorderValues: orders && ((key, values) => update(transform(now => orderedValues(now, key, values)))),
    renameSettings: (from, to) => transform(now => renamedValueOrder(now, from, to)),
    valueSettings: (key, from, to) => transform(now => renamedValue(now, key, from, to)),
  }
}
