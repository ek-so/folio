import { useEffect, useState } from 'react'
import { Camera, Eye, EyeSlash } from '@phosphor-icons/react'
import { toast } from 'sonner'
import MoreMenu from '@/components/MoreMenu.jsx'
import { CardTile } from '@/components/ui/card-tile.jsx'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu.jsx'
import { useBlob } from '@/hooks/useBlob.js'
import { capturePreview, previewPath } from './capturePreview.js'

export default function CollectionCard({ link, folder, services, hidden, canEdit, onToggle }) {
  const { href, label } = link
  const [path, setPath] = useState(null)
  const [busy, setBusy] = useState(false)
  const entry = path && services.entries[path]
  const supported = typeof navigator.mediaDevices?.getDisplayMedia === 'function'

  useEffect(() => {
    let active = true
    previewPath(folder, href).then(next => { if (active) setPath(next) }, () => {})
    return () => { active = false }
  }, [folder, href])

  async function capture() {
    setBusy(true)
    try {
      const image = await capturePreview()
      await services.savePreview(image, path, folder)
      toast.success('Preview saved')
    } catch (error) {
      if (error.name !== 'NotAllowedError' && error.name !== 'AbortError') {
        toast.error(error.message || 'Couldn’t capture the preview.')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <CardTile
      media={entry && <PreviewImage key={entry.sha} sha={entry.sha} />}
      titleFirst
      title={<><span className="block truncate font-medium">{label}</span><span className="block truncate text-xs text-muted-foreground">{href}</span></>}
      tooltip={href}
      onClick={() => window.open(href, '_blank', 'noopener,noreferrer')}
      trailing={canEdit && (
        <MoreMenu label={`Actions for ${label}`} inRow sections={[
          <>
            <DropdownMenuItem disabled={busy || !path || !supported || services.locked(path)} onSelect={capture}>
              <Camera />{busy ? 'Capturing…' : !supported ? 'Capture unavailable' : entry ? 'Replace preview…' : 'Capture preview…'}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onToggle}>
              {hidden ? <Eye /> : <EyeSlash />}{hidden ? 'Show link' : 'Hide link'}
            </DropdownMenuItem>
          </>,
        ]} />
      )}
    />
  )
}

function PreviewImage({ sha }) {
  const { base64, error } = useBlob(sha)
  if (base64) return <img src={`data:image/jpeg;base64,${base64}`} alt="" className="aspect-video w-full rounded-sm object-cover" />
  return (
    <span className="flex aspect-video w-full items-center justify-center rounded-sm bg-muted px-space text-muted-foreground">
      {error === 'offline' ? 'Preview unavailable offline' : error ? 'Preview couldn’t load' : 'Loading preview…'}
    </span>
  )
}
