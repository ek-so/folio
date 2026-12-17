import { useState } from 'react'
import { Note } from '@phosphor-icons/react'
import FolderSheet from '@/components/FolderSheet.jsx'
import { ListRow } from '@/components/ui/list-row.jsx'
import { PinPicker } from '../pinned/PinnedSetup.jsx'

// Picks what a Links collection reads: a folder (with the root) or a single note. Starts on `step` ('folder' or 'note'); the
// folder step offers the note one. `onPick({ folder } | { file }, first)`: `first` (ch => ch) makes a new note, to apply in the
// same step. The sheet closes after a pick
export default function SourceSheet({ services, step: start = 'folder', onPick, onClose }) {
  const [step, setStep] = useState(start)
  if (step === 'note') {
    return (
      <PinPicker
        services={services} withFolders={false} title="Select note"
        onPick={(file, first) => { onPick({ file }, first); onClose() }}
        onClose={onClose}
      />
    )
  }
  return (
    <FolderSheet
      title="Select folder"
      folders={['', ...services.folders]}
      onPick={folder => { onPick({ folder }); return null }}
      onClose={() => { if (step === 'folder') onClose() }}
    >
      <ListRow icon={<Note className="size-5" />} title="Use a single note instead…" onClick={() => setStep('note')} />
    </FolderSheet>
  )
}
