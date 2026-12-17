import { useState, useEffect } from 'react'
import { init, setRepo, getUser, isAuthError } from '../lib/github.js'
import { cache } from '../lib/cache.js'
import { storage, localChanges } from '../lib/storage.js'
import { repoOf } from '../lib/url.js'

function applyRepo(full) {
  const slash = full.indexOf('/')
  setRepo(full.slice(0, slash), full.slice(slash + 1))
}

// What the app keeps of GitHub's user: the login, and the picture's address (Profile shows it)
const signedIn = u => ({ id: u.id, login: u.login, avatar: u.avatar_url ?? null })

// Token, user and repo. Starts from the cached user so the app opens
// offline; signs out only when GitHub rejects the token.
export function useAuth() {
  const [user, setUser] = useState(null)
  const [repo, setRepoState] = useState(null)
  const [ready, setReady] = useState(false)
  const [repoList, setRepoList] = useState(null) // the repos the token can reach, as the repo step loaded them; kept while the token is
  const [repos, setRepos] = useState(storage.getRepos) // used on this device, latest first
  // A repo that opened (its files loaded: App), first in the list of those used on this device; one that GitHub refuses never gets there
  const remember = full => { storage.addRepo(full); setRepos(storage.getRepos()) }

  useEffect(() => {
    const token = storage.getToken()
    if (!token) return setReady(true)
    init(token)
    const savedRepo = storage.getRepo()
    if (savedRepo) applyRepo(savedRepo)

    const cachedUser = storage.getUser()
    if (cachedUser) {
      setUser(cachedUser)
      setRepoState(savedRepo)
      setReady(true)
    }
    getUser().then(gh => {
      if (storage.getToken() !== token) return
      const u = signedIn(gh)
      storage.setUser(u)
      setUser(u)
      setRepoState(savedRepo)
    }).catch(e => {
      if (isAuthError(e) && storage.getToken() === token) {
        window.dispatchEvent(new Event('folio:flush'))
        storage.expireToken()
        setUser(null)
        setRepoState(null)
      }
    }).finally(() => setReady(true))
  }, [])

  // Back on the token step from the repo step (the sign-in's stepper): still signed in, the token shown to keep or change
  const [editingToken, setEditingToken] = useState(false)

  // Signs in with `token`; the same one again (back on the token step, unchanged) just goes on. A token GitHub
  // refuses leaves the one in use as it was
  async function authenticate(token) {
    if (user && token === storage.getToken()) return setEditingToken(false)
    init(token)
    let u
    try {
      u = signedIn(await getUser())
      const previous = storage.getUser()
      const switching = previous && (previous.id && u.id
        ? previous.id !== u.id
        : previous.login.toLowerCase() !== u.login.toLowerCase())
      if (switching) {
        if (localChanges.others(undefined, true).some(([, ch]) => Object.keys(ch.base).length)) {
          throw Object.assign(new Error('Pending changes belong to another account.'), { account: previous.login })
        }
        await cache.clearAll()
        storage.clearSession()
        setRepos([])
      }
    } catch (e) {
      const old = storage.getToken()
      if (old) init(old)
      throw e
    }
    storage.setToken(token)
    setRepoList(null)
    storage.setUser(u)
    setUser(u)
    setEditingToken(false)
    // A tab opened by a share link before signing in (or whose token expired on the way): on to its repo
    const linked = storage.getRepo() ?? repoOf(window.location.search)
    if (linked && !repo) { applyRepo(linked); storage.startTab(linked); setRepoState(linked) }
  }

  function selectRepo(full) {
    applyRepo(full)
    storage.setRepo(full)
    setRepoState(full)
  }

  // Open the app in another repo: a fresh start there, nothing carried over
  // but the page. Its local changes stay stored under each repo.
  function switchRepo(full) {
    storage.setRepo(full) // the app reloads, and remembers it once it opens
    storage.clearRepoSession()
    window.location.assign(import.meta.env.BASE_URL)
  }

  function signOut() {
    setEditingToken(false)
    storage.clearSession()
    setRepoList(null)
    setUser(null)
    setRepoState(null)
  }

  return {
    user, repo, repos, remember, repoList, setRepoList, ready, authenticate, selectRepo, switchRepo, signOut,
    editingToken, editToken: () => setEditingToken(true), token: () => storage.getToken() ?? '',
  }
}
