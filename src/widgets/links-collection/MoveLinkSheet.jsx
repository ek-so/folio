import { useState } from 'react'
import { MagnifyingGlass } from '@phosphor-icons/react'
import { SearchInput } from '@/components/ui/search-input.jsx'
import BottomSheet, { SheetActions } from '@/components/BottomSheet.jsx'
import TitleNameFields from '@/components/TitleNameFields.jsx'
import { Button } from '@/components/ui/button.jsx'
import { Label } from '@/components/ui/label.jsx'
import { useTitleName } from '@/hooks/useTitleName.js'
import DestinationList, { unavailableNote } from './DestinationList.jsx'
import { destinationRows } from './linksCollection.js'
import { moveLink } from './moveLink.js'

// Picks where a link goes (`moveLink`): another note in the repository, or a new one (the same list as Add link). `into`: the
// folder its card was dropped on, which is then what's listed, starting on its first note, or on New note… when it has none
export default function MoveLinkSheet({ services, folder, link, into, onClose }) {
  const current = `${folder ? folder + '/' : ''}${link.file}`
  const [query, setQuery] = useState('')
  const [result, setResult] = useState(null)
  const [local, setLocal] = useState(() => {
    const rows = destinationRows(into ?? folder, services.entries, services.folders)
    const free = r => r.kind === 'file' && r.path !== current && !unavailableNote(services, r.path)
    const other = into === undefined ? rows.find(free) ?? rows.find(r => r.kind === 'new') : rows.find(r => r.kind === 'new' || free(r))
    return { kind: other.kind, path: other.path }
  })
  const searching = !!query.trim()
  const target = searching ? result : local
  const [error, setError] = useState('')
  const fields = useTitleName()

  function submit(e) {
    e.preventDefault()
    if (!target || target.path === current) return
    const why = moveLink(services, current, link.href, target.kind === 'new' ? { ...target, name: fields.name.trim(), title: fields.title.trim() } : target)
    if (why) return setError(why)
    onClose()
  }

  return (
    <BottomSheet title="Move link" description={<span className="block truncate">{link.href}</span>} onClose={onClose}>
      <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col gap-3">
        <Label htmlFor="move-link-search">Move to</Label>
        <SearchInput id="move-link-search" icon={MagnifyingGlass} placeholder="Search notes across the repository…"
          value={query} onChange={e => { setQuery(e.target.value); setResult(null); setError('') }}
          onKeyDown={e => { if (e.key === 'Enter') e.preventDefault() }}
        />
        <DestinationList
          services={services} folder={into ?? folder} target={target} query={query}
          onTarget={next => {
            if (searching) setResult(next)
            else setLocal(next)
            setError('')
          }}
          except={current} exceptWhy="The link is in this note"
        />
        {target?.kind === 'new' && <TitleNameFields fields={fields} onEdit={() => setError('')} />}
        {error && <p className="text-destructive-ink text-xs">{error}</p>}
        <SheetActions>
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={!target}>Move</Button>
        </SheetActions>
      </form>
    </BottomSheet>
  )
}
