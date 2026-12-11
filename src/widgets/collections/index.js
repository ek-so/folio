import { Link } from '@phosphor-icons/react'
import { later } from '@/lib/later.js'
import { collectionsPath, parseCollection, writeCollection } from './collections.js'

export default {
  type: 'collections',
  label: 'Collections',
  icon: Link,
  Widget: later(() => import('./CollectionsWidget.jsx')),
  Setup: later(() => import('./CollectionsSetup.jsx')),
  moved(ch, id, from, to, isDir, { config }) {
    if (!isDir) return ch
    const settings = parseCollection(config.readIn(ch, collectionsPath(id)))
    if (!settings || (settings.folder !== from && !settings.folder.startsWith(from + '/'))) return ch
    return writeCollection(config, id, { ...settings, folder: to + settings.folder.slice(from.length) })(ch)
  },
  removed: (ch, id, { config }) => config.erase(collectionsPath(id))(ch),
}
