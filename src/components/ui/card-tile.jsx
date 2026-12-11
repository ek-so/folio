import { cn } from '@/lib/utils'
import { Tip } from './tooltip.jsx'
import { Dot } from './dot.jsx'

// The tinted square behind a card's icon (`tint`: { className, style }, FileIcon's iconTint); also on an audio file's page
export function TileIcon({ tint, children }) {
  return <span style={tint?.style} className={cn('flex size-12 shrink-0 items-center justify-center rounded-sm transition-colors', tint?.className)}>{children}</span>
}

// One tile of the cards layout (File manager): `icon` large on top, `title` under
// it (`tall`: two lines tall even for a short name, so tiles are the same height; File manager
// sets it when any name in the folder wraps), `trailing` (⋯) in the top right corner. Takes the same
// props as ListRow (plus `tint`: { className, style } of the square behind the icon), so a list and its cards show the same things.
// `titleFirst` puts a left-aligned title above edge-to-edge media with room for its menu.
// `className` and `tileProps` (drag and drop) go on the tile itself.
export function CardTile({ icon, media, title, titleFirst, trailing, onClick, tint, tall, dimmed, changed, disabled, tooltip, className, tileProps }) {
  // The tooltip is on the whole row, so it also explains a row that can't be opened
  return (
    <Tip content={tooltip}>
    <div
      {...tileProps}
      className={cn(
        'group relative flex flex-col rounded-lg border border-border',
        titleFirst ? 'bg-card hover-lift' : 'transition-colors hover:bg-secondary/60 has-[[data-state=open]]:bg-secondary/60',
        className,
      )}
    >
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        className={cn(
          'flex min-w-0 flex-1 flex-col rounded-sm text-sm outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-default',
          titleFirst ? 'items-start text-left' : 'items-center gap-2 px-2 pb-3 pt-space text-center',
          dimmed && 'opacity-50',
        )}
      >
        {!titleFirst && (media ?? <TileIcon tint={tint}>{icon}</TileIcon>)}
        <span className={cn(
          'line-clamp-2 w-full break-words',
          tall && 'min-h-[2lh]',
          titleFirst && 'p-space',
          titleFirst && trailing && 'pr-[calc(var(--spacing-control-md)+var(--space)*2)]',
        )}>
          <span data-card-label>
            {title}
            {changed && <Dot className="ml-1.5 align-middle" />}
          </span>
        </span>
        {titleFirst && media && <span className="mt-auto block w-full overflow-hidden rounded-b-lg border-t border-border">{media}</span>}
      </button>
      {trailing && <div className={cn('absolute', titleFirst ? 'right-2.5 top-2.5' : 'right-1 top-1')}>{trailing}</div>}
    </div>
    </Tip>
  )
}
