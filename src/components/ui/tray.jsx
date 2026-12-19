import { forwardRef } from 'react'
import { DotsSixVertical, CaretDown, CaretUp, Plus } from '@phosphor-icons/react'
import { cn, DASHED } from '@/lib/utils'
import { Button } from './button.jsx'

// A tinted, rounded box that groups what's inside it under a small title: a board's column, a planner's day.
// `className` and other props go on the box (a column's drag and drop).
export const Tray = forwardRef(function Tray({ className, ...props }, ref) {
  return <div ref={ref} className={cn('flex flex-col gap-space-sm rounded-xl bg-secondary/60 p-space-sm', className)} {...props} />
})

// A tray's title row: `grip` shows the drag indicator before it (a tray that can be moved)
export function TrayTitle({ grip, children }) {
  return (
    <div className="flex min-h-control-md items-center gap-1 pl-space-sm pr-space-xs">
      {grip && <DotsSixVertical className="size-4 shrink-0 text-foreground/60" aria-hidden />}
      <h3 className="min-w-0 flex-1 truncate text-sm font-semibold">{children}</h3>
    </div>
  )
}

// A tray's own text buttons under its cards (`ghost-quiet`)
export const TRAY_ROW = 'justify-start gap-2 px-3 text-sm font-normal'

// What a tray of cards ends with, the same in every widget (a board's column, a planner's day and list group, a links
// note): once all its cards show, `newLabel` (`onNew`; `disabled` when it can't be changed) as a dashed slot shaped like a
// card (DASHED); then, plain and aligned left, Show `more` more (`onShowMore`) while some are folded away, or Show less
// (`onShowLess`, given once they were shown) to fold them again. Without `onNew` (a planner: its + is in the title), only
// those. `grid`: inside the cards' grid of columns (a planner's day, a links note): the slot takes the next cell, Show
// more / less a row of its own, one column wide
export function TrayFooter({ more, onShowMore, onShowLess, newLabel, onNew, disabled, grid }) {
  const row = cn(TRAY_ROW, grid && 'col-start-1 w-full self-start')
  return (
    <>
      {!more && onNew && (
        <Button variant="ghost-quiet" disabled={disabled} className={cn('h-auto min-h-control min-w-0 self-stretch rounded-lg border', DASHED)} onClick={onNew}>
          <Plus /> {newLabel}
        </Button>
      )}
      {more > 0
        ? <Button variant="ghost-quiet" className={row} onClick={onShowMore}><CaretDown /> Show {more} more</Button>
        : onShowLess && <Button variant="ghost-quiet" className={row} onClick={onShowLess}><CaretUp /> Show less</Button>}
    </>
  )
}
