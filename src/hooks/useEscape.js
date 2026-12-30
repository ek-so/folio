import { useEffect, useRef } from 'react'

const OPEN = ':is([role="dialog"], [role="alertdialog"], [role="menu"])[data-state="open"]' // a popover, dialog, sheet or menu (not a tooltip)

// Escape anywhere on the page calls `onEscape`, whatever has the focus; not when it closes something open over the page (looked
// for before that closes it), when a field keeps it to itself (InlineRename), or while a word is being composed
export function useEscape(onEscape) {
  const latest = useRef(onEscape)
  latest.current = onEscape
  useEffect(() => {
    let covered = false
    const before = e => { if (e.key === 'Escape') covered = !!document.querySelector(OPEN) }
    const after = e => { if (e.key === 'Escape' && !covered && !e.isComposing) latest.current() }
    window.addEventListener('keydown', before, true)
    window.addEventListener('keydown', after)
    return () => {
      window.removeEventListener('keydown', before, true)
      window.removeEventListener('keydown', after)
    }
  }, [])
}
