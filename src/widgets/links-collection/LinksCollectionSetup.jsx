import { fileName } from '@/lib/files.js'
import SourceSheet from './SourceSheet.jsx'
import { writeCollection } from './linksCollection.js'

export default function LinksCollectionSetup({ services, onCreate, onClose }) {
  return (
    <SourceSheet
      services={services}
      onPick={(source, first = ch => ch) => {
        const name = source.file ? fileName(source.file) : source.folder.split('/').pop() || services.repoName
        onCreate(id => ch => writeCollection(services.config, id, { ...source, hidden: [] })(first(ch)), name)
      }}
      onClose={onClose}
    />
  )
}
