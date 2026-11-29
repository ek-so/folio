import { LinkBreak, BookOpen, Images, ClockCounterClockwise, Bell } from '@phosphor-icons/react'
import { PAGE } from '../lib/pages.js'
import ViewMenu, { ViewsTitle } from './ViewMenu.jsx'
import PageTitle from './PageTitle.jsx'
import PageIcon from './PageIcon.jsx'
import AppLogo from './AppLogo.jsx'
import BrandName from './BrandName.jsx'
import BottomSheet from './BottomSheet.jsx'
import { Button } from './ui/button.jsx'
import { ListRow } from './ui/list-row.jsx'
import { Separator } from './ui/separator.jsx'
import { Dot } from './ui/dot.jsx'
import NotificationCount from './NotificationCount.jsx'
import ProfileAvatar from './ProfileAvatar.jsx'

// The phone navigation: the app's logo and name, in an outlined button (on the top bar) opens a `BottomSheet` like every
// other prompt, titled with the same logo and name. First the views under their title (`ViewsTitle`: "Views" and its ⋯), each with its ⋯ (`ViewMenu`,
// `viewActions`), then the other main pages (`pages`): File manager, Assets and Graph; then Notifications (with its red
// count, `dueReminders`, as in the rail; the button gets a red dot on its corner meanwhile, like Sync's), Recent
// updates, Broken links (count) and Documentation, then apart under a separator of its own Profile (the GitHub picture,
// `avatar`, as its icon) (the repository, settings and Sign out; its ← comes back here: `open` and
// `onOpenChange` are App's, `onProfile('menu')`). `current` is the open page, highlighted. Choosing a page closes it.
export default function AccountMenu({ current, pages, viewActions, onNavigate, brokenCount, dueReminders, avatar, onProfile, open, onOpenChange: setOpen }) {
  const go = fn => () => { setOpen(false); fn() }
  const page = p => (
    <li key={p.id}>
      <ListRow
        icon={<PageIcon page={p} />} title={<PageTitle page={p} />} active={current === p.id} onClick={go(() => onNavigate(p.id))}
        trailing={p.view && <ViewMenu view={p} actions={viewActions} inRow onPick={() => setOpen(false)} />}
      />
    </li>
  )
  const fixed = (id, Icon, title, extra) => (
    <li><ListRow icon={<Icon />} title={title} active={current === id} onClick={go(() => onNavigate(id))} trailing={extra} /></li>
  )
  // From edge to edge of the sheet, as its header's line (out of the list's 4px and the sheet's 24px sides)
  const separator = <Separator className="mx-[calc(var(--space-xs)-var(--space-lg))] my-space-sm data-[orientation=horizontal]:w-auto" />
  return (
    <>
      <Button variant="outline" aria-label={dueReminders ? `Menu, ${dueReminders} notifications` : 'Menu'} aria-haspopup="dialog" className="relative" onClick={() => setOpen(true)}>
        <AppLogo className="size-5 shrink-0" /><BrandName small />
        {dueReminders > 0 && <Dot tone="destructive" size="md" corner />}
      </Button>
      {open && (
        <BottomSheet
          title={<span className="flex items-center gap-space-sm"><AppLogo className="size-6 shrink-0" /><BrandName /></span>}
          onClose={() => setOpen(false)}
          onOpenAutoFocus={e => e.preventDefault()}
        >
          <nav aria-label="Main" className="-mx-space-xs">
            <ViewsTitle actions={viewActions} onPick={() => setOpen(false)} className="pr-2" />
            <ul>
              {pages.filter(p => p.view).map(page)}
            </ul>
            {separator}
            <ul>
              {pages.filter(p => p.id === PAGE.FILES).map(page)}
              {fixed(PAGE.ASSETS, Images, 'Assets')}
              {pages.filter(p => p.id === PAGE.GRAPH).map(page)}
            </ul>
            {separator}
            <ul>
              {fixed(PAGE.NOTIFICATIONS, Bell, 'Notifications', dueReminders > 0 && <NotificationCount count={dueReminders} className="mx-space-sm" />)}
              {fixed(PAGE.HISTORY, ClockCounterClockwise, 'Recent updates')}
              {fixed(PAGE.LINKS, LinkBreak, 'Broken links', brokenCount > 0 && <span className="px-space-sm text-sm text-muted-foreground">{brokenCount}</span>)}
              {fixed(PAGE.DOCS, BookOpen, 'Documentation')}
            </ul>
            {separator}
            <ul>
              <li><ListRow icon={<ProfileAvatar src={avatar} />} title="Profile" onClick={go(() => onProfile('menu'))} /></li>
            </ul>
          </nav>
        </BottomSheet>
      )}
    </>
  )
}
