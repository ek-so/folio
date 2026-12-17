import { allowSiteIcons } from '@/lib/siteIcons.js'
import { useState } from 'react'
import { DotsThree, Globe, FileText, File, Folder, LinkBreak, PencilSimple, Trash } from '@phosphor-icons/react'
import CopyLinkItem from './CopyLinkItem.jsx'
import MiddleCut from './MiddleCut.jsx'
import { menuSections } from './MoreMenu.jsx'
import { cn, own } from '@/lib/utils.js'
import { Badge, INLINE_ICON } from './ui/badge.jsx'
import { Button } from './ui/button.jsx'
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from './ui/dropdown-menu.jsx'
import { useSingleOpen } from '../hooks/useSingleOpen.jsx'
import { useShareLink } from '../hooks/useShareLink.js'
import { useIconsContext } from '../hooks/useIcons.js'

const REPO_ICONS = { note: FileText, file: File, folder: Folder, missing: LinkBreak }

// A website's favicon (the supplied image URL or Google's favicon service), a globe while offline or when it has none
export function Favicon({ href, src, className }) {
  const [failed, setFailed] = useState(false)
  let host = ''
  try { host = new URL(href).hostname } catch { /* not a web address */ }
  if (!host || failed || !allowSiteIcons()) return <Globe className={cn(INLINE_ICON, 'text-muted-foreground', className)} />
  return <img loading="lazy" referrerPolicy="no-referrer" src={src ?? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=32`} alt="" className={cn(INLINE_ICON, 'rounded-[3px]', className)} onError={() => setFailed(true)} />
}

// A link in the note preview or a description (InlineMarkdown): a badge with the site's favicon, or what
// it points to in the repo (its emoji when it has one, lib/icons.js; grey when it's missing), and its text, a bit softer than the note's; at most 420px wide (less where its container is), a longer text cut
// in the middle (`MiddleCut`). A tap
// opens it (whoever shows it handles that). Beside it, split off by a 1px gap, a ⋯ of its own (`own`: a
// click on it never opens a board card) with Copy link (`CopyLinkItem`: the share link of what it points to in the repo, as every Copy link does; a website's
// address, or the link as written when what it points to is missing), Edit link and Remove (the last two only
// with `onEdit` / `onRemove`).
export default function LinkBadge({ href, text, kind, path, onEdit, onRemove }) {
  const shareLink = useShareLink()
  const copied = path && kind !== 'missing' ? shareLink(path, kind === 'folder') : href
  const [open, setOpen] = useSingleOpen()
  const Icon = REPO_ICONS[kind]
  const emoji = useIconsContext().iconOf(path && kind !== 'missing' ? path : '') // a note's or folder's emoji in place of its icon
  return (
    <span className="link-badge mt-px inline-flex h-[calc(1lh-2px)] max-w-[min(420px,100%)] gap-px align-top">
      <Badge as="a" inline href={href} data-badge className={cn('mt-0 h-full rounded-r-none', kind === 'missing' ? 'text-muted-foreground' : 'text-foreground/75')}>
        {emoji ? <span aria-hidden className="flex size-[1em] shrink-0 items-center justify-center leading-none">{emoji}</span> : Icon ? <Icon className={cn(INLINE_ICON, kind === 'missing' ? 'text-muted-foreground' : 'text-primary')} /> : <Favicon href={href} />}
        <MiddleCut text={text} />
      </Badge>
      <DropdownMenu open={open} onOpenChange={setOpen}>
        <DropdownMenuTrigger asChild>
          <Button variant="secondary" size="icon" aria-label="Link actions" {...own} className="size-auto h-full shrink-0 aspect-square rounded-l-none rounded-r-full text-muted-foreground [&_svg]:size-[1em]">
            <DotsThree weight="bold" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" onCloseAutoFocus={e => e.preventDefault()}>
          {menuSections([
            <>
              <CopyLinkItem link={copied} />
              {onEdit && <DropdownMenuItem onSelect={onEdit}><PencilSimple /> Edit link</DropdownMenuItem>}
            </>,
            onRemove && <DropdownMenuItem variant="destructive" onSelect={onRemove}><Trash /> Remove</DropdownMenuItem>,
          ])}
        </DropdownMenuContent>
      </DropdownMenu>
    </span>
  )
}
