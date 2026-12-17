import { Link } from '@phosphor-icons/react'
import { later } from '@/lib/later.js'
import { collectionsPath, parseCollection, writeCollection } from './linksCollection.js'

export default {
  type: 'collections',
  label: 'Links collection',
  icon: Link,
  Widget: later(() => import('./LinksCollectionWidget.jsx')),
  Setup: later(() => import('./LinksCollectionSetup.jsx')),
  moved(ch, id, from, to, isDir, { config }) {
    const settings = parseCollection(config.readIn(ch, collectionsPath(id)))
    if (!settings) return ch
    // Its note follows renames and moves (the note's own, or its folder's)
    if (settings.file) {
      const file = settings.file === from ? to : isDir && settings.file.startsWith(from + '/') ? to + settings.file.slice(from.length) : settings.file
      return file === settings.file ? ch : writeCollection(config, id, { ...settings, file })(ch)
    }
    if (!isDir || (settings.folder !== from && !settings.folder.startsWith(from + '/'))) return ch
    return writeCollection(config, id, { ...settings, folder: to + settings.folder.slice(from.length) })(ch)
  },
  removed: (ch, id, { config }) => config.erase(collectionsPath(id))(ch),
}
