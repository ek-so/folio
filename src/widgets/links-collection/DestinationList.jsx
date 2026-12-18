import { Plus } from '@phosphor-icons/react'
import { EMPTY, EmptyMessage } from '@/components/EmptyState.jsx'
import FileIcon from '@/components/FileIcon.jsx'
import { ListRow } from '@/components/ui/list-row.jsx'
import { destinationRows } from './linksCollection.js'

export const noteName = path => path.split('/').pop().replace(/\.md$/, '')
// Why a note can't be written to, or null
export const unavailableNote = (services, path) => services.locked(path) ? 'This note is locked' : services.notes[path] === undefined ? 'This note isn’t on this device yet' : null
const INDENT = 'calc(var(--space) * 2)'

// The structure of a collection's folder as a list to pick where a link goes (Add link's Save in, Move to…): folders, their
// notes (one to pick; `except`: a note that can't be, with `exceptWhy` as its tooltip) and in every folder New note…, which
// asks its title and file name in the sheet. `target`: { kind: 'file' | 'new', path } (a note, or a folder for a new note);
// `onTarget(target)`
export default function DestinationList({ services, folder, target, onTarget, except, exceptWhy, query }) {
  const rows = destinationRows(folder, services.entries, services.folders, query)
  if (!rows.length) return <EmptyMessage emoji={EMPTY.found} size="sm">No notes found</EmptyMessage>
  return (
    <ul className="-mx-space-xs flex max-h-72 min-h-0 flex-col gap-0.5 overflow-y-auto overscroll-contain" data-no-pull>
      {rows.map(row => {
        const indent = <span aria-hidden className="shrink-0" style={{ width: `calc(${INDENT} * ${row.depth})` }} />
        if (row.kind === 'folder') {
          return <li key={`d:${row.path}`}><ListRow leading={indent} icon={<FileIcon path={row.path} dir />} title={row.path.split('/').pop()} disabled /></li>
        }
        if (row.kind === 'file') {
          const why = row.path === except ? exceptWhy : unavailableNote(services, row.path)
          return (
            <li key={`f:${row.path}`}>
              <ListRow
                leading={indent} icon={<FileIcon path={row.path} />} title={noteName(row.path)} description={row.description} disabled={!!why} tooltip={why}
                active={target?.kind === 'file' && target.path === row.path} onClick={e => { e.preventDefault(); onTarget({ kind: 'file', path: row.path }) }}
              />
            </li>
          )
        }
        return (
          <li key={`n:${row.path}`}>
            <ListRow
              leading={indent} icon={<Plus className="size-5 shrink-0" />} title="New note…"
              active={target?.kind === 'new' && target.path === row.path} onClick={e => { e.preventDefault(); onTarget({ kind: 'new', path: row.path }) }}
            />
          </li>
        )
      })}
    </ul>
  )
}
