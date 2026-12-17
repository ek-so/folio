import { useEffect, useState } from 'react'
import { blobShaOf, toBase64 } from '../lib/github.js'
import { isCollectionPreview } from '../lib/viewsConfig.js'
import { cache } from '../lib/cache.js'
import { assetPath, assetMarkdown } from '../lib/noteAssets.js'
import { nameError, freePath, virtualFiles, upload, replaceUpload, MAX_UPLOAD_BYTES } from '../lib/changes.js'

// Files dropped or picked on this device, added to a folder as local changes (synced with everything else), for `repo`
// (useRepo) and `assets` (useAssets: when each was added). `add(fileList, folder)`: each file's bytes are stored in the
// offline cache first, and only then is the change recorded, placed against the changes and GitHub's files as they are
// then (a sync may have run meanwhile): the file it replaces if it's still there, else the first free name. A taken name
// asks first: `clash` ({ name, folder, resolve(choice) }: 'replace', 'keep' or 'skip') while it does; what couldn't be
// added is listed in `errors` ([name, reason]) until `clearErrors()`. A file dropped anywhere else never opens in place
// of the app.
export function useUploads(repo, assets, locks) {
  const [clash, setClash] = useState(null)
  const [errors, setErrors] = useState([])

  useEffect(() => {
    const block = e => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault() }
    window.addEventListener('dragover', block)
    window.addEventListener('drop', block)
    return () => {
      window.removeEventListener('dragover', block)
      window.removeEventListener('drop', block)
    }
  }, [])

  async function storeFile(file, path, replace, validate) {
    const bytes = new Uint8Array(await file.arrayBuffer())
    const sha = await blobShaOf(bytes)
    try {
      await cache.storeUpload(sha, toBase64(bytes))
    } catch (cause) {
      throw new Error('Couldn’t store the file on this device.', { cause })
    }
    if (await cache.getBlob(sha) === undefined) throw new Error('Couldn’t store the file on this device.')
    let target
    repo.update(c => {
      const remoteFiles = repo.remoteFiles()
      const now = virtualFiles(remoteFiles, c)
      validate?.(now)
      if (replace && now[path] && !locks.canReplace(c, path)) {
        throw Object.assign(new Error('Locked or unable to verify the lock. Keep both files instead.'), { locked: true })
      }
      target = replace && now[path] ? path : freePath(c, now, path)
      const next = replace && now[path] ? replaceUpload(c, now[path], sha) : upload(c, remoteFiles, target, sha)
      return isCollectionPreview(target) ? next : assets.record(target)(next)
    })
    return target
  }

  // Files dropped or pasted into the note `notePath`, stored in its folder's `.assets` (lib/noteAssets.js; a taken name
  // is numbered, never asked about). Gives the markdown that points to each one stored, in order; the rest are listed in `errors`.
  async function attach(fileList, notePath) {
    if (!repo.remote) {
      setErrors([...fileList].map(f => [f.name, 'Files are still loading. Try again in a moment.']))
      return []
    }
    const failed = []
    const markdown = []
    const stamp = Date.now()
    let n = 0
    for (const file of fileList) {
      const reason = nameError(file.name)
        || (file.size > MAX_UPLOAD_BYTES ? 'Larger than 25 MB, the most a phone can reliably handle.' : null)
      if (reason) { failed.push([file.name, reason]); continue }
      try {
        const path = await storeFile(file, assetPath(notePath, file, stamp + n++), false)
        markdown.push(assetMarkdown(path, file))
      } catch {
        failed.push([file.name, 'Couldn\'t store it on this device (storage full or unavailable).'])
      }
    }
    setErrors(failed)
    return markdown
  }

  async function add(fileList, folder) {
    if (!repo.remote) {
      setErrors([...fileList].map(f => [f.name, 'Files are still loading. Try again in a moment.']))
      return
    }
    const failed = []
    for (const file of fileList) {
      const reason = nameError(file.name)
        || (file.size > MAX_UPLOAD_BYTES ? 'Larger than 25 MB, the most a phone can reliably handle.' : null)
      if (reason) { failed.push([file.name, reason]); continue }
      const path = folder ? `${folder}/${file.name}` : file.name
      let replace = false
      if (virtualFiles(repo.remoteFiles(), repo.latest())[path]) {
        const choice = await new Promise(resolve => setClash({ name: file.name, folder, path, resolve }))
        setClash(null)
        if (choice === 'skip') continue
        if (choice === 'replace') replace = true
      }
      try {
        await storeFile(file, path, replace)
      } catch (error) {
        failed.push([file.name, error.locked ? error.message : 'Couldn\'t store it on this device (storage full or unavailable).'])
      }
    }
    setErrors(failed)
  }

  return { add, attach, storeFile, clash, errors, clearErrors: () => setErrors([]) }
}
