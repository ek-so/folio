import { useState } from 'react'
import PropertyEditor from './PropertyEditor.jsx'
import ConfirmModal from './ConfirmModal.jsx'
import { valueColors } from '@/lib/frontmatter.js'
import { plural } from '@/lib/plural.js'

// The shared property editor (PropertyEditor) with its values' removal confirmed first, for a widget's property or a
// table's column: `act` ({ valuesOf, valueCount, removeValue, editValue, reorderValues, and addValue when a value can be
// added without a note taking it }). `unit`: what has the values ('note'; a table's 'row')
export default function WidgetPropertyEditor({ act, name, onRename, colors, canColor, scopeName, group, initialValue, onBack, onClose, unit = 'note' }) {
  const [removing, setRemoving] = useState(null)
  const values = group?.values ?? act.valuesOf(name)
  const count = value => act.valueCount(name, value)

  if (removing !== null) return (
    <ConfirmModal
      title={`Remove “${removing}” from ${name}?`}
      description={`This removes the value from ${plural(count(removing), unit)} in ${scopeName}. It changes on GitHub when you sync.`}
      onConfirm={() => { act.removeValue(name, removing); setRemoving(null) }}
      onClose={() => setRemoving(null)}
    />
  )

  return (
    <PropertyEditor
      name={name} values={values} initialValue={initialValue} uniqueValues={!!group} colors={valueColors(name, values, colors[name])}
      count={count} scopeName={scopeName}
      onRename={onRename}
      onAdd={group?.onAdd ?? act.addValue} hidden={group?.hidden} onToggle={group?.onToggle}
      canColor={canColor}
      onEdit={(from, to, color) => act.editValue(name, from, to, color)}
      onRemove={setRemoving}
      onReorder={values => act.reorderValues(name, values)}
      onClose={onClose} onBack={onBack} unit={unit}
    />
  )
}
