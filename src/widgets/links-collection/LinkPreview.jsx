import { useEffect, useRef, useState } from 'react'
import { ArrowClockwise, Camera, Trash } from '@phosphor-icons/react'
import { EMPTY, EmptyMessage } from '@/components/EmptyState.jsx'
import ConfirmModal from '@/components/ConfirmModal.jsx'
import { Button } from '@/components/ui/button.jsx'
import { Input } from '@/components/ui/input.jsx'
import { Label } from '@/components/ui/label.jsx'
import { cn } from '@/lib/utils.js'
import { useBlob } from '@/hooks/useBlob.js'
import { previewPaths } from './captureLinkPreview.js'

export function useLinkPreview(services, folder, href) {
  const [result, setResult] = useState(null)
  useEffect(() => {
    if (!href) return
    let active = true
    previewPaths(folder, href).then(
      paths => { if (active) setResult({ folder, href, paths }) },
      () => { if (active) setResult({ folder, href, error: 'Couldn’t load the preview address.' }) },
    )
    return () => { active = false }
  }, [folder, href])
  const current = result?.href === href && result?.folder === folder ? result : null
  const paths = current?.paths
  const stored = paths && [paths.saved, paths.legacy].filter(path => services.previewEntry(path))
  return { paths, stored, entry: stored?.length ? services.previewEntry(stored[0]) : null, error: current?.error }
}

export function PreviewImage({ sha }) {
  const { base64, error } = useBlob(sha)
  if (base64) return <img src={`data:image/jpeg;base64,${base64}`} alt="" className="aspect-video w-full object-cover" />
  return (
    <span className="flex aspect-video w-full items-center justify-center bg-muted px-space text-muted-foreground">
      {error === 'offline' ? 'Preview unavailable offline' : error ? 'Preview couldn’t load' : 'Loading preview…'}
    </span>
  )
}

function DraftImage({ image }) {
  const ref = useRef(null)
  useEffect(() => {
    const url = URL.createObjectURL(image)
    ref.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [image])
  return <img ref={ref} alt="Selected screenshot" className="aspect-video w-full object-contain" />
}

// A button opens the native image picker. The surrounding form handles drops and pastes.
export default function LinkPreview({ href, preview, image, removed, busy, dragging, onImage, onRemove }) {
  const picker = useRef(null)
  const [choosing, setChoosing] = useState(null)
  const [confirming, setConfirming] = useState(false)
  const entry = !removed && preview.entry
  const hasImage = image || entry
  const canCapture = typeof navigator.mediaDevices?.getDisplayMedia === 'function'
  const actionLabel = canCapture ? 'sr-only @[25rem]:not-sr-only' : 'sr-only @[17rem]:not-sr-only'
  const picking = href && choosing === href

  return (
    <div className="flex flex-col gap-space-sm">
      <Label htmlFor="link-screenshot">Preview (optional)</Label>
      <Input id="link-screenshot" ref={picker} type="file" accept="image/*" className="hidden" disabled={busy}
        onChange={e => {
          const file = e.target.files[0]
          if (file) onImage(file)
          e.target.value = ''
        }}
      />
      <div className={cn('relative overflow-hidden rounded-md', dragging && 'ring-2 ring-ring')}>
        {image ? <DraftImage image={image} /> : entry ? <PreviewImage key={entry.sha} sha={entry.sha} /> : (
          <div className="relative rounded-md border border-dashed border-border bg-secondary">
            <EmptyMessage emoji={EMPTY.files} className="px-space py-8">
              <Button type="button" variant="ghost" disabled={busy} onClick={() => picker.current.click()}
                className="h-auto p-0 text-foreground after:absolute after:inset-0 hover:bg-transparent">
                Choose image
              </Button>
              <span className="mt-space-xs hidden md:block">Drop or paste a screenshot here</span>
            </EmptyMessage>
          </div>
        )}
        {dragging && hasImage && (
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/50 px-space text-center text-base font-semibold text-white">
            Drop to replace image
          </span>
        )}
      </div>
      {hasImage && <p className="text-xs text-muted-foreground">All cards with this URL share the preview.</p>}
      <div className="@container flex items-center gap-space-sm">
        {canCapture && <Button type="button" variant="ghost" className="px-space-sm" disabled={busy || !href} onClick={() => {
          if (picking) {
            setChoosing(null)
            return onImage()
          }
          window.open(href, '_blank', 'noopener,noreferrer')
          setChoosing(href)
        }}><Camera /><span className={hasImage ? 'sr-only @[18rem]:not-sr-only' : undefined}>{picking ? 'Choose tab' : 'Capture preview'}</span></Button>}
        {hasImage && <div className="ml-auto flex items-center gap-space-sm">
          <Button type="button" variant="ghost" className="px-space-sm" disabled={busy} onClick={() => picker.current.click()}>
            <ArrowClockwise /><span className={actionLabel}>Replace</span>
          </Button>
          <Button type="button" variant="ghost-destructive" className="px-space-sm" disabled={busy} onClick={() => setConfirming(true)}>
            <Trash /><span className={actionLabel}>Remove</span>
          </Button>
        </div>}
      </div>
      {picking && <p className="text-xs text-muted-foreground">Once the site loads, choose its tab to capture a screenshot.</p>}
      {confirming && <ConfirmModal title="Remove preview?"
        description={image ? 'Discard the selected image and return to the previous preview.' : 'Saving will remove the preview for all cards with this URL, including any older preview in this folder.'}
        onClose={() => setConfirming(false)} onConfirm={() => { onRemove(); setConfirming(false) }} />}
    </div>
  )
}
