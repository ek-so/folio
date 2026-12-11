import { useEffect, useState } from 'react'
import { Camera, Eye, EyeSlash } from '@phosphor-icons/react'
import { toast } from 'sonner'
import BottomSheet, { SheetActions } from '@/components/BottomSheet.jsx'
import { Button } from '@/components/ui/button.jsx'
import MoreMenu from '@/components/MoreMenu.jsx'
import { CardTile } from '@/components/ui/card-tile.jsx'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu.jsx'
import { useBlob } from '@/hooks/useBlob.js'
import { capturePreview, previewPaths } from './capturePreview.js'

export default function CollectionCard({ link, folder, services, hidden, canEdit, onToggle }) {
  const { href, label } = link
  const [paths, setPaths] = useState(null)
  const [picking, setPicking] = useState(false)
  const [busy, setBusy] = useState(false)
  const path = paths?.saved
  const entry = paths && (services.previewEntry(path) ?? services.entries[paths.legacy])
  const supported = typeof navigator.mediaDevices?.getDisplayMedia === 'function'

  useEffect(() => {
    let active = true
    previewPaths(folder, href).then(next => { if (active) setPaths(next) }, () => {})
    return () => { active = false }
  }, [folder, href])

  function openSite() {
    window.open(href, '_blank', 'noopener,noreferrer')
  }

  function startCapture() {
    openSite()
    setPicking(true)
  }

  async function capture() {
    setBusy(true)
    try {
      const image = await capturePreview()
      await services.savePreview(image, path)
      setPicking(false)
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
    <>
      <CardTile
        media={entry && <PreviewImage key={entry.sha} sha={entry.sha} />}
        titleFirst
        className="bg-card hover:bg-card hover-lift"
        title={<><span className="block truncate font-medium">{label}</span><span className="block truncate text-xs text-muted-foreground">{href}</span></>}
        tooltip={href}
        onClick={openSite}
        trailing={canEdit && (
          <MoreMenu label={`Actions for ${label}`} inRow sections={[
            <>
              <DropdownMenuItem disabled={busy || !path || !supported || services.locked(path)} onSelect={startCapture}>
                <Camera />{busy ? 'Capturing…' : !supported ? 'Capture unavailable' : entry ? 'Replace preview…' : 'Capture preview…'}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={onToggle}>
                {hidden ? <Eye /> : <EyeSlash />}{hidden ? 'Show link' : 'Hide link'}
              </DropdownMenuItem>
            </>,
          ]} />
        )}
      />
      {picking && (
        <BottomSheet
          title={entry ? 'Replace preview' : 'Capture preview'}
          description="Once the website loads, return here and choose its tab in the browser picker."
          onClose={() => setPicking(false)}
        >
          <SheetActions>
            <Button onClick={capture} disabled={busy || !canEdit || services.locked(path)}>
              <Camera />{busy ? 'Capturing…' : 'Choose tab'}
            </Button>
          </SheetActions>
        </BottomSheet>
      )}
    </>
  )
}

function PreviewImage({ sha }) {
  const { base64, error } = useBlob(sha)
  if (base64) return <img src={`data:image/jpeg;base64,${base64}`} alt="" className="aspect-video w-full object-cover" />
  return (
    <span className="flex aspect-video w-full items-center justify-center bg-muted px-space text-muted-foreground">
      {error === 'offline' ? 'Preview unavailable offline' : error ? 'Preview couldn’t load' : 'Loading preview…'}
    </span>
  )
}
