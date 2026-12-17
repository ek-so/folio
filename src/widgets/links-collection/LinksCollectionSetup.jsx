import SourceSheet from './SourceSheet.jsx'
import { writeCollection } from './linksCollection.js'

export default function LinksCollectionSetup({ services, onCreate, onClose }) {
  return (
    <SourceSheet
      services={services}
      onPick={(source, first = ch => ch) => onCreate(id => ch => writeCollection(services.config, id, { ...source, hidden: [] })(first(ch)))}
      onClose={onClose}
    />
  )
}
