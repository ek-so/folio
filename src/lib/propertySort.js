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
