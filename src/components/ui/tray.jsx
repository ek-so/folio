import { forwardRef } from 'react'
import { DotsSixVertical, CaretDown, CaretUp } from '@phosphor-icons/react'
import { cn } from '@/lib/utils'
import { Button } from './button.jsx'

// A tinted, rounded box that groups what's inside it under a small title: a board's column, a planner's day.
// `className` and other props go on the box (a column's drag and drop).
export const Tray = forwardRef(function Tray({ className, ...props }, ref) {
  return <div ref={ref} className={cn('flex flex-col gap-space-sm rounded-xl bg-secondary/60 p-space-sm', className)} {...props} />
})

// A tray's title row: `grip` shows the drag indicator before it (a tray that can be moved)
export function TrayTitle({ grip, count, children }) {
  return (
    <div className="flex min-h-control-md items-center gap-1 pl-space-sm pr-space-xs">
      {grip && <DotsSixVertical className="size-4 shrink-0 text-foreground/60" aria-hidden />}
      <h3 className="min-w-0 truncate text-sm font-semibold">{children}</h3>
      {count != null && <span className="shrink-0 text-sm tabular-nums text-muted-foreground">· {count}</span>}
    </div>
  )
}

// A tray's own text buttons under its cards (`ghost-quiet`)
export const TRAY_ROW = 'justify-start gap-2 px-3 text-sm font-normal'

// Grid footers start on their own row, one column wide.
export function TrayFooter({ more, onShowMore, onShowLess, grid }) {
  const row = cn(TRAY_ROW, grid && 'col-start-1 w-full self-start')
  return more > 0
    ? <Button variant="ghost-quiet" className={row} onClick={onShowMore}><CaretDown /> Show {more} more</Button>
    : onShowLess && <Button variant="ghost-quiet" className={row} onClick={onShowLess}><CaretUp /> Show less</Button>
}
