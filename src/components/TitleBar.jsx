import { useContext } from 'react'
import { pageInfo } from '../lib/pages.js'
import { cn } from '@/lib/utils.js'
import { FolderTreeMenu } from './NavTree.jsx'
import { NavContext } from '../hooks/useNav.js'
import PageTitle from './PageTitle.jsx'

// Top of the content box, on every page: for a file or folder its name as an outlined button with ▾ that opens the tree of the folder you're in
// (FolderTreeMenu; `nameMenu` in its place: File manager's root has RepoMenu); `changed`: unsaved dot, inside the name button after the name. An app page
// (`page`: Home, Graph…) shows its title in bold, 8px in, in line with a widget's title. `badge` (symlinks pointing here) inside the name button's outline, after ▾ (right after the title when there's no name button); `children`:
// the item's actions on the right (⋯, then +, ✏️ or ✓). A border sets it
// apart from the content below.
export default function TitleBar({ page, name, nameMenu, changed, badge, children }) {
  const { views } = useContext(NavContext) ?? {}
  return (
    <div className="shrink-0 border-b border-border p-space">
      <div className="flex min-h-control items-center gap-space-sm">
        <div className="flex min-w-0 flex-1 items-center gap-space-sm">
          <h1 className={cn('min-w-0 truncate text-base font-bold', page ? 'px-space-xs' : 'flex')}>{page ? <PageTitle page={pageInfo(page, views)} /> : nameMenu ?? <FolderTreeMenu name={name} changed={changed} badge={badge} />}</h1>
          {(page || nameMenu) && badge}
        </div>
        {children && <div className="flex shrink-0 items-center gap-space-sm">{children}</div>}
      </div>
    </div>
  )
}
