import ConfirmModal from './ConfirmModal.jsx'
import ProfileSheet from './ProfileSheet.jsx'
import { count, normalize } from '../lib/changes.js'
import { plural } from '../lib/plural.js'
import { localChanges } from '../lib/storage.js'

// Profile, and the Sign out it leads to. `open`: the one that's open ({ kind: 'profile' | 'signOut' }) or null, changed by
// `onOpen`; `profile`: ProfileSheet's own props; `unsynced`: how many changes the open repo has that aren't on GitHub
export default function AccountDialogs({ open, onOpen, profile, unsynced, onSignOut }) {
  const close = () => onOpen(null)
  if (open?.kind === 'profile') return <ProfileSheet {...profile} onSignOut={() => onOpen({ kind: 'signOut' })} onClose={close} />
  if (open?.kind === 'signOut') return <SignOut repo={profile.repo} unsynced={unsynced} onConfirm={onSignOut} onClose={close} />
  return null
}

// Every repo's unsynced changes go with signing out: this one's and those stored for others
function SignOut({ repo, unsynced, onConfirm, onClose }) {
  const others = localChanges.others(repo).map(([, ch]) => count(normalize(ch))).reduce((a, b) => a + b, 0)
  const total = unsynced + others
  return (
    <ConfirmModal
      title="Sign out?"
      description={total
        ? `You have ${plural(total, 'unsynced change')}${others ? ` (${others} in other repos)` : ''}. Signing out removes them from this device.`
        : 'The offline copies of your notes are removed from this device, and you\'ll need your token to sign in again.'}
      confirm="Sign out"
      onConfirm={onConfirm}
      onClose={onClose}
    />
  )
}
