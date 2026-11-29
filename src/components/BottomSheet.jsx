import { useEffect } from 'react'
import { ArrowLeft, X } from '@phosphor-icons/react'
import { Button } from './ui/button.jsx'
import { Separator } from './ui/separator.jsx'
import { cn } from '@/lib/utils.js'
import { Sheet, SheetContent } from './ui/sheet.jsx'
import { Dialog, DialogContent, DialogTitle, DialogDescription, DialogClose } from './ui/dialog.jsx'
import { useVisualViewport } from '../hooks/useKeyboardInset.js'
import { useIsDesktop } from '../hooks/useIsDesktop.js'

// Radix locks the page while a dialog is open. If a lock outlives every open
// dialog (overlapping menus/dialogs can cause that), nothing reacts until a
// reload, so clear it once this sheet is gone and no other dialog is open.
function releaseStalePageLock() {
  setTimeout(() => {
    if (document.querySelector('[role=dialog][data-state=open]')) return
    if (document.body.style.pointerEvents === 'none') document.body.style.pointerEvents = ''
  }, 0)
}

// Every sheet's and dialog's header, one row: ← (`onBack`, optional), the title with the `description` under it
// (optional), and ✕ on the right, all three centered on each other. The buttons reach 8px into the padding around, so
// the row is no taller than its text and their icons sit near the content's edges. (Sheet and Dialog are the same Radix
// dialog, so its Title, Description and Close serve both.)
function OverlayHeader({ title, description, onBack }) {
  return (
    <div className="flex items-center gap-space-sm">
      {onBack && (
        <Button variant="ghost" size="icon" aria-label="Back" tooltip="Back" className="-my-space-sm -ml-space-sm shrink-0" onClick={onBack}>
          <ArrowLeft />
        </Button>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <DialogTitle className="truncate text-lg font-bold leading-tight">{title}</DialogTitle>
        {description && <DialogDescription className="text-sm text-muted-foreground">{description}</DialogDescription>}
      </div>
      <DialogClose asChild>
        <Button variant="ghost" size="icon" aria-label="Close" className="-my-space-sm -mr-space-sm shrink-0 text-muted-foreground hover:text-foreground">
          <X />
        </Button>
      </DialogClose>
    </div>
  )
}


// Under a dialog's header, the 16px where what scrolls fades into its color, from edge to edge (over its 24px sides); it
// lies over the scrolling part's own top padding, so it fades only what's scrolled under it
const FADE_DOWN = 'pointer-events-none absolute -inset-x-space-lg top-full h-space bg-gradient-to-b from-card to-transparent'

// A sheet's buttons (Cancel, Save…), its last row: they stay at the bottom while the rest scrolls (sticky in the sheet's
// scrolling body, so they can sit inside a form and still submit it). Their row reaches the sheet's sides, its top 16px
// a fade from clear into the sheet's color, so what scrolls under it fades out and what's above it at rest is never
// covered: so put them in no box with sides of its own, or the sheet scrolls sideways. `className` for their own alignment
export function SheetActions({ className, children }) {
  return (
    <div className={cn('sticky -bottom-1 z-10 -mx-space-lg -mb-1 flex justify-end gap-space-sm bg-[linear-gradient(to_bottom,transparent,var(--card)_var(--space))] px-space-lg pt-space pb-1', className)}>
      {children}
    </div>
  )
}

// Every prompt: a sheet from the bottom on phones, a centered dialog from 768px, with the same header (`OverlayHeader`:
// `title`, `description`, `onBack`). `onBack`: a ← before the title, back to where the sheet came from (a step inside
// it); `wide`: a wider dialog, for content to read (a note). It reaches no higher than 24px from the screen's top on a
// phone (above the keyboard), and keeps 64px clear above and below as a dialog: the header stays put and the rest
// scrolls under it, its buttons (`SheetActions`) staying at the bottom
export default function BottomSheet({ title, description, onBack, wide, onClose, onOpenAutoFocus, children }) {
  const isDesktop = useIsDesktop()
  const { keyboard, height: seen } = useVisualViewport()
  useEffect(() => releaseStalePageLock, [])
  // The header: on a phone sheet a line from edge to edge (over its 24px sides) 24px under it, as far as the sheet's top
  // is above it, where what scrolls stops;
  // in a dialog, 16px where what scrolls fades into its color instead (FADE_DOWN)
  const header = (
    <div className={cn('shrink-0', isDesktop && 'relative z-10')}>
      <OverlayHeader title={title} description={description} onBack={onBack} />
      {isDesktop ? <div aria-hidden className={FADE_DOWN} /> : <Separator className="-mx-space-lg mt-space-lg data-[orientation=horizontal]:w-auto" />}
    </div>
  )
  // The scrolling body reaches into the sheet's 24px sides (and 4px below) so rows that do, and focus rings, aren't cut
  // off, and up to the header (its line, or under a dialog's fade), its content starting 16px below it
  const body = (
    <div data-no-pull className="-mx-space-lg -mt-space -mb-1 flex min-h-0 flex-1 flex-col gap-space overflow-y-auto overflow-x-hidden overscroll-contain px-space-lg pt-space pb-1">
      {children}
    </div>
  )
  const describedBy = description ? {} : { 'aria-describedby': undefined }

  if (isDesktop) {
    return (
      <Dialog open onOpenChange={open => !open && onClose()}>
        <DialogContent className={cn('max-h-[calc(100dvh-2*4rem)]', wide && 'max-w-3xl')} showCloseButton={false} onOpenAutoFocus={onOpenAutoFocus} {...describedBy}>
          {header}
          {body}
        </DialogContent>
      </Dialog>
    )
  }

  return (
    <Sheet open onOpenChange={open => !open && onClose()}>
      <SheetContent
        side="bottom"
        showCloseButton={false}
        className="mx-auto w-full max-w-[680px] gap-space rounded-t-2xl bg-card p-space-lg"
        style={{
          bottom: keyboard,
          // Up to 24px from the top of what's seen: with the keyboard open, the part of the screen above it (iOS also
          // shifts that part down the page to show the field, so the screen's own height would take the top off)
          maxHeight: `calc(${keyboard ? `${seen}px` : '100dvh'} - var(--safe-top) - var(--space-lg))`,
          paddingBottom: keyboard ? '1.5rem' : 'calc(1.5rem + var(--safe-bottom))',
        }}
        onOpenAutoFocus={onOpenAutoFocus}
        {...describedBy}
      >
        {header}
        {body}
      </SheetContent>
    </Sheet>
  )
}
