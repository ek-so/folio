import { useState, useEffect, useMemo } from 'react'
import { getBlobBase64 } from '../lib/github.js'
import { imageMime } from '../lib/files.js'
import { useRetry } from './useRetry.js'

// Data URLs for the repo images at `paths` (in `files`), loaded through the API (works for private repos
// and offline once cached). Maps path -> data URL; one that isn't here yet, or couldn't be fetched, has none (asked for
// again: useRetry). Kept by blob sha, so an image replaced under the same name shows the new one.
export function useRepoImages(paths, files) {
  const [blobs, setBlobs] = useState({}) // sha -> base64, or null if unavailable
  useRetry(setBlobs)
  const key = JSON.stringify([...new Set(paths)].flatMap(p => files[p]?.sha && imageMime(p) ? [[p, files[p].sha]] : []))
  const wanted = useMemo(() => JSON.parse(key), [key]) // [path, sha], the same list while the images are

  useEffect(() => {
    const missing = [...new Set(wanted.map(([, sha]) => sha))].filter(sha => !(sha in blobs))
    if (!missing.length) return
    let cancelled = false
    Promise.all(missing.map(sha => getBlobBase64(sha).then(b => [sha, b], () => [sha, null]))).then(entries => {
      if (!cancelled) setBlobs(prev => ({ ...prev, ...Object.fromEntries(entries) }))
    })
    return () => { cancelled = true }
  }, [wanted, blobs])

  return useMemo(() => Object.fromEntries(wanted.filter(([, sha]) => blobs[sha]).map(([p, sha]) => [p, `data:${imageMime(p)};base64,${blobs[sha]}`])), [wanted, blobs])
}
