import { useEffect, useState } from 'react'
import { ArrowSquareOut } from '@phosphor-icons/react'
import BottomSheet, { SheetActions } from './BottomSheet.jsx'
import { Button } from './ui/button.jsx'
import { Segmented } from './ui/segmented.jsx'
import { EmptyMessage, EMPTY } from './EmptyState.jsx'
import Loading from './Loading.jsx'
import ProfileAvatar from './ProfileAvatar.jsx'
import { listCollaborators, isNetworkError } from '../lib/github.js'
import { READER, EDITOR } from '../lib/roles.js'

const ROLES = [[EDITOR, 'Editor'], [READER, 'Reader']]

// Profile's People step (the repo's owner only): everyone else `repo` is shared with on GitHub, each an Editor or a Reader
// (`roles`: useRoles; `onRole(login, role)`, a local change like any other). Inviting and removing people is GitHub's:
// Manage access opens it there. When GitHub can't be asked, those who already have a role are still listed.
export default function PeopleSheet({ repo, owner, roles, onRole, onBack, onClose }) {
  const [people, setPeople] = useState(null) // [{ login, avatar }] once GitHub answered
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    setError('')
    listCollaborators().then(
      list => { if (!cancelled) setPeople(list) },
      e => { if (!cancelled) setError(isNetworkError(e) ? "You're offline: connect to the internet to see everyone." : "Couldn't load the people from GitHub.") },
    )
    return () => { cancelled = true }
  }, [repo, attempt])

  const same = (a, b) => a.toLowerCase() === b.toLowerCase()
  const others = (people ?? []).filter(p => !same(p.login, owner))
  const shown = people || error ? [...others, ...roles.listed.filter(login => !others.some(p => same(p.login, login))).map(login => ({ login }))] : null

  return (
    <BottomSheet title="People" description="Readers can open everything in this repo, but not change it in Folio." onBack={onBack} onClose={onClose} onOpenAutoFocus={e => e.preventDefault()}>
      {error && (
        <div className="flex flex-col items-start gap-space-sm">
          <p className="text-sm text-destructive-ink">{error}</p>
          <Button variant="secondary" onClick={() => setAttempt(n => n + 1)}>Try again</Button>
        </div>
      )}
      {!roles.canEdit ? <p className="text-sm text-destructive-ink">The roles can't be read right now, so they can't be changed here.</p>
        : !shown ? <Loading rows={2} /> : shown.length > 0 ? (
        <ul className="flex flex-col gap-space-sm">
          {shown.map(p => (
            <li key={p.login} className="flex min-h-control items-center gap-space-sm">
              <ProfileAvatar src={p.avatar} />
              <span className="min-w-0 flex-1 truncate">{p.login}</span>
              <Segmented value={roles.roleOf(p.login)} onChange={role => onRole(p.login, role)} options={ROLES} label={`Role of ${p.login}`} />
            </li>
          ))}
        </ul>
      ) : !error && <EmptyMessage size="sm" emoji={EMPTY.list}>Only you have access. Invite someone on GitHub: once they accept, they show here.</EmptyMessage>}
      <p className="text-xs text-muted-foreground">This prevents accidental changes in Folio. On GitHub itself, everyone you invite can still change the files.</p>
      <SheetActions>
        <Button variant="secondary" onClick={() => window.open(`https://github.com/${repo}/settings/access`, '_blank', 'noopener,noreferrer')}><ArrowSquareOut /> Manage access on GitHub</Button>
      </SheetActions>
    </BottomSheet>
  )
}
