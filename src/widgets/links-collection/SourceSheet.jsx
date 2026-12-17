import { Folder } from '@phosphor-icons/react'
import { ListRow } from '@/components/ui/list-row.jsx'
import { PinPicker } from '../pinned/PinnedSetup.jsx'

// Picks what a Links collection reads, in the regular search sheet (`PinPicker`): a folder or a single note, found by
// typing, or New note… (the whole repository is the row above it). `onPick({ folder } | { file }, first)`: `first`
// (ch => ch) makes a new note, to apply in the same step. The sheet closes after a pick
export default function SourceSheet({ services, onPick, onClose }) {
  const pick = (source, first) => { onPick(source, first); onClose() }
  return (
    <PinPicker
      services={services} title="Select folder or note"
      extra={<ListRow icon={<Folder className="size-5" />} title="Whole repository" onClick={() => pick({ folder: '' })} />}
      onPick={(path, first) => pick(services.folders.includes(path) ? { folder: path } : { file: path }, first)}
      onClose={onClose}
    />
  )
}
