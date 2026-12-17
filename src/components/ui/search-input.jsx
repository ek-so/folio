import { forwardRef, useRef } from 'react'
import { X } from '@phosphor-icons/react'
import { cn } from '@/lib/utils'
import { Input } from './input.jsx'
import { Button } from './button.jsx'

// Custom, because shadcn has no search field that clears: every search field (Search, folders, emoji, repos) is
// an `Input` with, while it has text, a small round grey-filled ✕ (24px, the icon 12px) inside on the right that empties it (`onChange` gets
// an event whose value is '') and keeps the focus in the field. `className` goes on the field, `wrapperClassName`
// on the box around it (its place in a row). `icon` (a Phosphor icon, the magnifier): shown inside on the left. No tooltip on the ✕: the sign-in screens have none (no TooltipProvider).
export const SearchInput = forwardRef(({ value, onChange, className, wrapperClassName, icon: Icon, ...props }, ref) => {
  const own = useRef(null)
  const setRef = el => {
    own.current = el
    if (typeof ref === 'function') ref(el)
    else if (ref) ref.current = el
  }
  return (
    <div className={cn('relative w-full', wrapperClassName)}>
      {Icon && <Icon aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />}
      <Input ref={setRef} value={value} onChange={onChange} autoCorrect="off" autoCapitalize="none" spellCheck="false" className={cn('pr-control', Icon && 'pl-9', className)} {...props} />
      {value && (
        <Button
          type="button" variant="ghost" size="icon-sm" aria-label="Clear search"
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-muted-foreground/20 text-muted-foreground hover:bg-muted-foreground/30 hover:text-foreground"
          onClick={() => { onChange({ target: { value: '' } }); own.current?.focus() }}
        >
          <X weight="bold" className="size-3" />
        </Button>
      )}
    </div>
  )
})
SearchInput.displayName = 'SearchInput'
