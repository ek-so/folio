import FolderSheet from '@/components/FolderSheet.jsx'
import { writeCollection } from './collections.js'

export default function CollectionsSetup({ services, onCreate, onClose }) {
  return (
    <FolderSheet
      title="Select folder"
      folders={['', ...services.folders]}
      onPick={folder => {
        onCreate(id => writeCollection(services.config, id, { folder, hidden: [] }))
        return null
      }}
      onClose={onClose}
    />
  )
}
