import FolderSheet from '@/components/FolderSheet.jsx'
import { writeCollection } from './linksCollection.js'

export default function LinksCollectionSetup({ services, onCreate, onClose }) {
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
