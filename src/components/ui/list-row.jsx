import { cn } from '@/lib/utils'
import { Tip } from './tooltip.jsx'
import { Button } from './button.jsx'
import { Dot } from './dot.jsx'

// One row of any list (file manager, folder tree, search, move, backlinks): a
// base-height (40px), rounded row, highlighted on hover or while its ⋯ menu is
// open. The row's own button holds `icon` (left), `title` and an optional
// `description` and does `onClick`. A description is muted: in a row narrower than 640px (a phone, a dialog like Search) a second line under the title (the row grows for it);
// from 640px wide (a page's list: the row's own width, a container query) it moves to the right, next to `trailing`, in the title's size, at most half the row (cut with …).
// The second line is small (text-xs); `bigDescription`: a card's description's size (text-sm; a planner list's dates). `leading` sits before that button (the tree's indent and
// chevron), `trailing` after it (⋯, a badge…). `active`: the open or selected item, accent-colored like every selection (`SELECTED`);
// `dimmed`: a hidden file or symlink, its icon and text faded (not the row's
// hover or ⋯); `changed`: the accent dot of local changes after the title;
// `disabled`: can't be opened, so the row doesn't light up on hover (only its trailing buttons do); `tooltip`: on the whole row (ui/tooltip.jsx). `compact`: 40px even with a ⋯ (4px around
// it, not 8px: the folder tree's rows).
// `className` and `rowProps` (drag and drop) go on the row itself.
// A selected item (the open page in the rail, the open item in a list): light accent fill, accent text
export const SELECTED = 'bg-primary/15 text-primary-ink hover:bg-primary/20 hover:text-primary-ink'

export function ListRow({ icon, title, description, bigDescription, leading, trailing, onClick, active, dimmed, changed, disabled, tooltip, compact, className, rowProps }) {
  // The tooltip is on the whole row, so it also explains a row that can't be opened
  return (
    <Tip content={tooltip}>
    <div
      {...rowProps}
      className={cn(
        'group @container flex min-h-control items-center rounded-sm transition-colors has-[[data-state=open]]:bg-secondary/60',
        !disabled && 'hover:bg-secondary/60',
        active && cn(SELECTED, 'has-[[data-state=open]]:bg-primary/20'),
        className,
      )}
    >
      {leading}
      <Button
        variant="ghost"
        className={cn(
          'h-auto min-h-control min-w-0 flex-1 justify-start gap-3 px-3 py-2 font-normal text-left hover:bg-transparent disabled:cursor-default disabled:opacity-100',
          dimmed && 'opacity-50 disabled:opacity-50',
          active && 'text-primary-ink hover:text-primary-ink',
        )}
        onClick={onClick}
        disabled={disabled}
      >
        {icon}
        <span className="min-w-0 flex-1">
          <span className="block truncate">
            {title}
            {changed && <Dot className="ml-1.5 align-middle" />}
          </span>
          {description && <span className={cn('block truncate text-muted-foreground @min-[40rem]:hidden', bigDescription ? 'text-sm' : 'text-xs')}>{description}</span>}
        </span>
        {description && <span className="hidden max-w-[50%] shrink-0 truncate text-muted-foreground @min-[40rem]:block">{description}</span>}
      </Button>
      {trailing && <div className={cn('flex shrink-0 items-center', compact ? 'py-space-xs pr-space-xs' : 'py-space-sm pr-space-sm')}>{trailing}</div>}
    </div>
    </Tip>
  )
}

// The scrolling list of rows in a popover or sheet (Properties, Edit widgets, Edit values): up to 256px tall, then it scrolls,
// reaching 4px past its box so the rows' hover fill lines up with the dialog's padding. Pull to refresh stays off. `fill`:
// in a sheet, it takes the sheet's room left instead (its parent a flex column that can shrink, `min-h-0 flex-1`), so
// what's around it stays put while only it scrolls
export function ListBox({ fill, className, ...props }) {
  return <ul data-no-pull className={cn('-mx-1 flex flex-col gap-0.5 overflow-y-auto', fill ? 'min-h-0 flex-1 overscroll-contain' : 'max-h-64', className)} {...props} />
}
