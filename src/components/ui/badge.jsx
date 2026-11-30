import * as React from 'react'
import { cn } from '@/lib/utils'

// A small pill-shaped label (a note's property, a date, a planner card's repeat, a link in the preview, symlinks
// pointing at a file); long text is cut. Takes a ref, so it can carry a tooltip (Tip); `as="button"` for one that opens something.
// Every colored badge is this one: `tone` (a color: `var(--tag-3)` for a value, `var(--destructive)` for a late date,
// `var(--primary)` for a repeat) tints it against the card (--tag-tint) and gives its text and icons the same hue mixed
// toward the text color (--ink), like all colored text. Without a tone it's grey. `hoverable`: a bit stronger on hover.
// `inline`: a badge written inside a line of text (a date, a link, a tag), one layout for all: as tall as the line less 2px
// (`1lh`, the line's height wherever it is, so it just fits), its content (in a span of its own, so the badge's height
// follows the line, not the smaller text) `0.875em` of the text around it with icons (`INLINE_ICON`, 1em of that), the same
// padding and place on the line (hung from the line's top, 1px down, so it never makes its line taller); only content and color differ
const INLINE_BADGE = 'mt-px h-[calc(1lh-2px)] px-2 py-0 align-top text-[length:inherit]'
export const INLINE_ICON = 'size-[1em] shrink-0'

export const Badge = React.forwardRef(function Badge({ as: Tag = 'span', tone, hoverable, inline, className, style, children, ...props }, ref) {
  return (
    <Tag
      ref={ref}
      style={tone ? { '--tone': tone, ...style } : style}
      className={cn(
        'inline-flex min-w-0 max-w-full items-center gap-1 rounded-full px-2.5 py-1 text-sm',
        tone
          ? cn('bg-[color-mix(in_oklab,var(--tone)_var(--tag-tint),var(--card))] text-[color:color-mix(in_oklab,var(--tone)_var(--ink),var(--foreground))]',
              hoverable && 'hover:bg-[color-mix(in_oklab,var(--tone)_calc(var(--tag-tint)_*_1.7),var(--card))]')
          : cn('bg-secondary text-secondary-foreground', hoverable && 'hover:bg-muted-foreground/15'),
        inline && INLINE_BADGE,
        className,
      )}
      {...props}
    >
      {inline ? <span className="inline-flex min-w-0 items-center gap-space-xs whitespace-nowrap text-[length:0.875em]">{children}</span> : children}
    </Tag>
  )
})
