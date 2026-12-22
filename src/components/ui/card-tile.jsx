import { cn } from '@/lib/utils'
import { Tip } from './tooltip.jsx'
import { Dot } from './dot.jsx'

// The tinted square behind a card's icon (`tint`: { className, style }, FileIcon's iconTint); also on an audio file's page
export function TileIcon({ tint, children }) {
  return <span style={tint?.style} className={cn('flex size-12 shrink-0 items-center justify-center rounded-sm transition-colors', tint?.className)}>{children}</span>
}

// The menu floats above the full-width label, on a gradient of the card's color. Only its button intercepts clicks.
// `iconTile`: no gradient, as nothing runs under it there (the label is below the icon) and the tile's own color changes on hover.
export function CardMenuOverlay({ children, iconTile = false }) {
  return (
    <div className={cn(
      'pointer-events-none absolute z-10 [&_button]:pointer-events-auto',
      'pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 pointer-fine:focus-within:opacity-100 pointer-fine:has-[[data-state=open]]:opacity-100',
      iconTile ? 'right-1 top-1' : 'right-2.5 top-2.5 rounded-sm bg-linear-to-r from-transparent via-card via-45% to-card pl-space-lg',
    )}>
      {children}
    </div>
  )
}

// One tile of the cards layout (File manager): `icon` large on top, `title` under
// it (`tall`: two lines tall even for a short name, so tiles are the same height; File manager
// sets it when any name in the folder wraps), `trailing` (⋯) in the top right corner. Takes the same
// props as ListRow (plus `tint`: { className, style } of the square behind the icon), so a list and its cards show the same things.
// `titleFirst` puts a left-aligned title above edge-to-edge media with room for its menu; `side` puts the media on the
// left, as tall as the tile and half again as wide (3:2: its title a line and one under it), and the left-aligned title in the rest (a
// link's preview card).
// `className` and `tileProps` (drag and drop) go on the tile itself.
export function CardTile({ icon, media, title, titleFirst, side, trailing, onClick, tint, tall, dimmed, changed, disabled, tooltip, className, tileProps }) {
  // The tooltip is on the whole row, so it also explains a row that can't be opened
  return (
    <Tip content={tooltip}>
    <div
      {...tileProps}
      className={cn(
        'group relative flex flex-col rounded-lg border border-border',
        titleFirst || side ? 'bg-card hover-lift' : 'transition-colors hover:bg-secondary/60 has-[[data-state=open]]:bg-secondary/60',
        // Paint the outline over the preview so fading it on hover exposes the image all the way to the edge.
        side && 'border-transparent after:pointer-events-none after:absolute after:-inset-px after:rounded-lg after:border after:border-border after:transition-colors hover:after:border-transparent',
        className,
      )}
    >
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        className={cn(
          'flex min-w-0 flex-1 rounded-sm text-sm outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-default',
          side ? 'flex-row items-stretch text-left' : 'flex-col',
          titleFirst ? 'items-start text-left' : !side && 'items-center gap-2 px-2 pb-3 pt-space text-center',
          dimmed && 'opacity-50',
        )}
      >
        {/* 3:2 of the tile's height, a title line and a line under it with the padding (2.375rem + 2 × --space), set as a width:
            Safari gives no width from an aspect ratio on a height that comes from the text beside it */}
        {side && media && <span className="relative -my-px -ml-px w-[calc((2.375rem+var(--space)*2)*1.5+1px)] shrink-0 self-stretch overflow-hidden rounded-l-lg border-r border-border [&>*]:absolute [&>*]:inset-0 [&>*]:size-full">{media}</span>}
        {!titleFirst && !side && (media ?? <TileIcon tint={tint}>{icon}</TileIcon>)}
        <span className={cn(
          'w-full break-words',
          side ? 'min-w-0 flex-1 self-center' : 'line-clamp-2',
          tall && 'min-h-[2lh]',
          (titleFirst || side) && 'p-space',
        )}>
          <span data-card-label>
            {title}
            {changed && <Dot className="ml-1.5 align-middle" />}
          </span>
        </span>
        {titleFirst && media && <span className="mt-auto block w-full overflow-hidden rounded-b-lg border-t border-border">{media}</span>}
      </button>
      {trailing && <CardMenuOverlay iconTile={!titleFirst && !side}>{trailing}</CardMenuOverlay>}
    </div>
    </Tip>
  )
}
