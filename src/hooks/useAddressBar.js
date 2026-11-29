import { useEffect, useRef } from 'react'
import { pageForUrl, urlForPage, existingView, placesOf } from '../lib/url.js'
import { trailTo } from '../lib/views.js'

// The browser's address kept in step with the page you're on and its view (`url`): each new page, folder or file is a
// history entry, so Back and Forward move between them. Back / Forward show the folder or file the address names, or
// what's left of it (`known()`: { files, folders } as they are now), through `setPage` and `setTrails`. `base`: the
// app's base path (the browser's own Back and Forward, or a swipe: the app has no buttons for them; Search lists what
// was opened lately). `repo`: in every address (lib/url.js); `setPlaces`: the widgets' places an address names
// (lib/url.js `at`), set on Back / Forward. Returns { replaceNext() }: the next change of address replaces the history
// entry instead (a rename or delete followed).
export function useAddressBar(base, url, repo, known, setPage, setTrails, setPlaces) {
  const repoRef = useRef(repo)
  repoRef.current = repo
  const started = useRef(false) // false until the first address is set (replaced, not pushed)
  const replacing = useRef(false)
  const knownRef = useRef(known)
  knownRef.current = known

  useEffect(() => {
    if (!url) return
    const here = window.location.pathname + window.location.search
    if (here !== url) {
      if (started.current && !replacing.current) history.pushState(null, '', url)
      else history.replaceState(history.state, '', url)
    }
    started.current = true
    replacing.current = false
  }, [url])

  useEffect(() => {
    const onPop = () => {
      const found = pageForUrl(base, window.location.pathname, window.location.search)
      if (!found) return
      window.dispatchEvent(new Event('folio:flush')) // typing in an open note first
      let { page: to, view } = found
      const { files, folders } = knownRef.current()
      if (view && files.size) view = existingView(view, files, folders)
      const at = placesOf(window.location.search)
      if (urlForPage(base, to, view, repoRef.current, at) !== window.location.pathname + window.location.search) replacing.current = true
      setPlaces(o => ({ ...o, ...at }))
      setPage(to)
      setTrails(o => ({ ...o, [to]: trailTo(to, o[to], view) }))
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  return { replaceNext: () => { replacing.current = true } }
}
