import * as AvatarPrimitive from '@radix-ui/react-avatar'
import { cn } from '@/lib/utils'

// shadcn/ui Avatar (copied: the CLI pulls packages Folio doesn't use), only what Folio uses: a round picture
// (`AvatarImage`), and what shows until it loads or when it can't (`AvatarFallback`: offline, no picture). Sized by
// its `className` (the icon's 16px by default, as an icon in a row)
function Avatar({ className, ...props }) {
  return <AvatarPrimitive.Root data-slot="avatar" className={cn('relative flex size-4 shrink-0 overflow-hidden rounded-full select-none', className)} {...props} />
}

function AvatarImage({ className, ...props }) {
  return <AvatarPrimitive.Image data-slot="avatar-image" className={cn('aspect-square size-full object-cover', className)} {...props} />
}

function AvatarFallback({ className, ...props }) {
  return <AvatarPrimitive.Fallback data-slot="avatar-fallback" className={cn('flex size-full items-center justify-center', className)} {...props} />
}

export { Avatar, AvatarImage, AvatarFallback }
