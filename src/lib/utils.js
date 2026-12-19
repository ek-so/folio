import { clsx } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

// tailwind-merge knows the app's own spacing tokens (index.css: control sizes
// and layout spacing), so `h-auto` replaces `h-control`, `gap-space` replaces
// `gap-space-sm`, and so on, instead of both landing in the class list. `hover-lift` (index.css) sets the
// transition, so it replaces a `transition-colors` (a Button's) instead of being overridden by it.
const twMerge = extendTailwindMerge({
  extend: {
    theme: { spacing: ['control', 'control-md', 'control-sm', 'space', 'space-sm', 'space-xs', 'space-lg', 'widget'] },
    classGroups: { transition: ['hover-lift'] },
  },
})

// A React event that came from a portal opened inside this element (a dialog, a popover): React passes it up
// through the component tree though it isn't inside the element on the page. A click handler that means "a click
// on me" ignores those
export const isPortaled = e => !e.currentTarget.contains(e.target)

// A click or press inside a badge or its popover (or a link badge's ⋯) is its own, never the
// note's or the card's (open it, start a drag, double tap to edit): React
// events pass through portals to the parent. Not on its dialogs: a press or click in them must reach the page,
// or a popover in them (a value's colors) doesn't close on a click beside it; the note and the card ignore
// events from portals instead (`isPortaled`). A touch from a dialog opened inside (a portal) is never stopped: React
// stops it on the page too, so the dialog's scroll lock, listening on the document, never sees the touch begin and
// cancels the dialog's scrolling
export const own = { onClick: e => e.stopPropagation(), onMouseDown: e => e.stopPropagation(), onTouchStart: e => { if (!isPortaled(e)) e.stopPropagation() } }

// Focuses `el` (selecting its text with `select`) without scrolling it into view: a sheet focuses its field as it opens,
// while it still slides up from below the screen, and iOS would scroll the page to show the field there, taking the
// sheet's top off the screen once it's in place
export function focusQuietly(el, select = false) {
  el?.focus({ preventScroll: true })
  if (select) el?.select?.()
}

export function cn(...inputs) {
  return twMerge(clsx(inputs))
}

// Every dashed outline (a card that's gone, undated or late; a slot to add one; a drop area): the planner's, a dash in
// the muted text color at half strength, over the element's own border
export const DASHED = 'border-dashed border-muted-foreground/50'
