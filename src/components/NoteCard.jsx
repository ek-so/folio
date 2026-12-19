import { CardMenuOverlay } from './ui/card-tile.jsx'
import { forwardRef } from 'react'
import { cn, isPortaled } from '@/lib/utils.js'
import { openLink } from '@/lib/previewLinks.js'
import PropertyBadges from '@/components/PropertyBadges.jsx'
import InlineMarkdown from './InlineMarkdown.jsx'
import { Dot } from './ui/dot.jsx'
import { fileName } from '@/lib/files.js'
import { frontMatter, noteTitle, DESCRIPTION } from '@/lib/frontmatter.js'
import { taskProgress, importantTexts, taggedTexts } from '@/lib/markdown.js'
import LockMark from './LockMark.jsx'
import { TreeView } from '@phosphor-icons/react'
import FileIcon from './FileIcon.jsx'
import { PLACEHOLDER } from './ui/placeholder.jsx'

// A long press on iPhones mustn't open the text or link callout instead of the drag
export const NO_CALLOUT = '[-webkit-touch-callout:none]'

// The drag's listeners, ignoring presses in a dialog opened from the card (React passes them up through the portal)
export const ownListeners = listeners => listeners && Object.fromEntries(Object.entries(listeners).map(([k, f]) => [k, e => { if (!isPortaled(e)) f(e) }]))

// A click on a card: a link in its description opens what it points to, anything else opens the card
// (`files`: the repo's paths as keys); a click in a dialog opened from the card is the dialog's
export const cardClick = (path, files, onOpen, onOpenFolder) => e => {
  if (isPortaled(e)) return
  const link = e.target.closest('a[href]')
  if (!link) return onOpen(path)
  e.preventDefault()
  openLink(link.getAttribute('href'), { path, files, onOpenFile: onOpen, onNavigate: onOpenFolder })
}

const ICON_SLOT = 'flex size-5 shrink-0 items-center justify-center'
const CARD_ROW = 'flex items-start gap-space-xs'

// What a card of a board, a planner or the Pinned widget shows: its icon (FileIcon: its emoji, changed in its ⋯, else a
// note's icon, or a folder's with `dir`: a pinned folder),
// the note's title, `detail` (a muted line under it, where a description sits and like one: how much a pinned folder holds), its description, every Markdown property's
// values, then `location` (a last line, lighter still, after a folder-tree icon: where a pinned note or folder is) (`overdue`: a planner's late card, its title faded and its date red; `locked`: a small lock before its title) and its
// checklist progress (`progress`: true, whenever it has tasks; 'open', only while some aren't ticked: a Pinned widget's card;
// false, never), and with `progress` true the note's Important items (`importantTexts`), a line each like the description under it, each after a small red dot. Stretched taller (a grid's row), its last badges sit at the bottom. A div, not a button: the badges in it are buttons
const NoteCard = forwardRef(function NoteCard({ path, text, dir, placeholderKeys = [], omitProperty, detail, location, progress = true, always = [], scopeName, files, menu, onChange, options, onRemoveValue, valueCount, chosen, onEditValue, onReorderValues, onRenameProperty, canColor, fixedKeys, dateKeys, badges, overdue, locked, className, ...props }, ref) {
  const fm = text === undefined ? [] : frontMatter(text)?.props ?? []
  // With `always` (a planner's date and repeat): the description first, then those in that order (shown empty when the
  // note lacks one), then the rest in the file's order (then any chosen property the note lacks, empty); without, all in the file's order
  const description = always.length ? fm.filter(p => p.key === DESCRIPTION) : []
  const first = text === undefined ? [] : always.map(key => fm.find(p => p.key === key) ?? { key, value: '' })
  const rest = fm.filter(p => !always.includes(p.key) && !description.includes(p))
  // A chosen property the note lacks is shown empty, at the end, like one it has without a value (to fill)
  const lacking = text === undefined ? [] : placeholderKeys.filter(key => !always.includes(key) && !fm.some(p => p.key === key)).map(key => ({ key, value: '' }))
  const shown = [...description, ...first, ...rest, ...lacking].filter(p => p.key !== omitProperty)
  const important = progress === true && text !== undefined ? [...importantTexts(text).map(line => ({ line, tone: 'destructive' })), ...taggedTexts(text).map(line => ({ line, tone: 'success' }))] : []
  const tasks = progress && text !== undefined ? taskProgress(text) : null
  return (
    <div
      ref={ref}
      role="button"
      tabIndex={0}
      onKeyDown={e => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); props.onClick?.(e) } }}
      className={cn('group relative flex w-full cursor-pointer touch-manipulation select-none flex-col gap-space-xs rounded-lg border border-border bg-card p-space text-left outline-none hover-lift focus-visible:ring-1 focus-visible:ring-ring', NO_CALLOUT, className)}
      {...props}
    >
      <div className={CARD_ROW}>
        <span className={ICON_SLOT}><FileIcon path={path} dir={dir} /></span>
        <span className={cn('min-w-0 flex-1 break-words text-sm font-medium', overdue && 'opacity-50')}>
          {locked && <LockMark />}
          {text === undefined ? fileName(path) : noteTitle(text, fileName(path))}
        </span>
        {menu && <CardMenuOverlay>{menu}</CardMenuOverlay>}
      </div>
      {detail && <p className="break-words pt-space-xs text-sm text-muted-foreground">{detail}</p>}
      <PropertyBadges afterDescription={important.length > 0 && (
        <div key="important" className="flex flex-col gap-space-xs">
          {important.map(({ line, tone }, i) => (
            <div key={i} className={CARD_ROW}>
              <span className={ICON_SLOT}><Dot tone={tone} /></span>
              <InlineMarkdown text={line} path={path} files={files} className="min-w-0 break-words text-sm text-muted-foreground line-clamp-3" />
            </div>
          ))}
        </div>
      )} props={shown} all={fm} withReminders path={path} files={files} clamp className="flex-1 pt-space-xs [&>[data-badges]:last-child]:mt-auto" onChange={onChange} options={options} onRemoveValue={onRemoveValue} valueCount={valueCount} scopeName={scopeName} chosen={chosen} onEditValue={onEditValue} onReorderValues={onReorderValues} onRenameProperty={onRenameProperty} canColor={canColor} fixedKeys={fixedKeys} dateKeys={dateKeys} badges={badges} overdue={overdue} />
      {location && <p className={cn('flex items-start gap-space-xs break-words text-sm', PLACEHOLDER)}><TreeView aria-hidden className="size-4 shrink-0 translate-y-0.5" /><span className="min-w-0">{location}</span></p>}
      {tasks && (progress === true || tasks.done < tasks.total) && <TaskProgress {...tasks} />}
    </div>
  )
})

// How many of the note's checklist items are ticked: a thin bar and "N/X", green once all are; nothing without any
function TaskProgress({ done, total }) {
  if (!total) return null
  return (
    <div className="flex items-center gap-space-sm pt-space-xs" aria-label={`${done} of ${total} tasks done`}>
      <div className="h-1 flex-1 overflow-hidden rounded-full bg-muted">
        <div className={cn('h-full rounded-full transition-[width]', done === total ? 'bg-success' : 'bg-primary')} style={{ width: `${(done / total) * 100}%` }} />
      </div>
      <span className="text-xs tabular-nums text-muted-foreground">{done}/{total}</span>
    </div>
  )
}

export default NoteCard
