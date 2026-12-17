const RECENT_KEY = 'folio_recent_'
const PUSHED_KEY = 'folio_pushed_'
const PUSHED_MAX = 500
const TOKEN_KEY = 'folio_token'
const REPO_KEY = 'folio_repo' // the repo last opened on this device: a new tab's
const TAB_REPO_KEY = 'folio_tab_repo' // this tab's repo (sessionStorage): tabs can be in different repos
// The names they were kept under before, moved to the new ones on first read so no one is signed out
const OLD_KEYS = { [TOKEN_KEY]: 'brain_gh_token', [REPO_KEY]: 'brain_gh_repo' }
const REPOS_KEY = 'folio_repos'
const USER_KEY = 'folio_user'
const THEME_KEY = 'folio_theme'
const TRAILS_KEY = 'folio_trails' // this tab's (sessionStorage); with `_<repo>`, where each repo was last left (localStorage)
const PAGE_KEY = 'folio_page'
const RAIL_WIDTH_KEY = 'folio_rail_width'
const RAIL_KEY = 'folio_rail_collapsed'
const FILES_VIEW_KEY = 'folio_files_view'
const CHANGES_KEY = 'folio_changes_'
const PLANNER_VIEW_KEY = 'folio_planner_view_'
const REMINDERS_KEY = 'folio_reminders_' // hooks/useReminderAlerts.js: those told, dismissed and seen on this device

function read(store, key) {
  try { return store.getItem(key) } catch { return null }
}

// `key`'s value, taking it from its old name (OLD_KEYS) the first time
function readMoved(key) {
  const value = read(localStorage, key)
  if (value !== null) return value
  const old = read(localStorage, OLD_KEYS[key])
  if (old !== null && write(localStorage, key, old)) write(localStorage, OLD_KEYS[key], null)
  return old
}

// false when it couldn't be stored (storage full or blocked)
function write(store, key, value) {
  try {
    if (value === null || value === undefined) store.removeItem(key)
    else store.setItem(key, value)
    return true
  } catch {
    return false
  }
}

export const storage = {
  // A rejected credential is not a request to discard work. Keep the owner for reauthentication.
  expireToken: () => {
    write(localStorage, TOKEN_KEY, null)
    write(localStorage, OLD_KEYS[TOKEN_KEY], null)
  },
  getToken: () => readMoved(TOKEN_KEY),
  setToken: (token) => write(localStorage, TOKEN_KEY, token),
  // This tab's repo, else the one last opened on the device (a new tab)
  getRepo: () => read(sessionStorage, TAB_REPO_KEY) ?? readMoved(REPO_KEY),
  // Chosen in the app: this tab's, and the device's last
  setRepo: (repo) => { write(sessionStorage, TAB_REPO_KEY, repo); return write(localStorage, REPO_KEY, repo) },
  // As the tab starts: the repo a link names (`linked`, lib/url.js repoOf) becomes this tab's alone, what was open in the
  // tab going with the repo it was in; without one, the tab keeps the repo it opens in, whatever other tabs choose later
  startTab: (linked) => {
    const current = storage.getRepo()
    if (linked && linked !== current) {
      storage.clearRepoSession()
      write(sessionStorage, TAB_REPO_KEY, linked)
    } else if (current) write(sessionStorage, TAB_REPO_KEY, current)
  },
  // Last signed-in GitHub user ({ login, avatar: its picture's address }), so the app can start offline
  getUser: () => {
    try { return JSON.parse(read(localStorage, USER_KEY)) } catch { return null }
  },
  setUser: (user) => write(localStorage, USER_KEY, user && JSON.stringify({ id: user.id, login: user.login, avatar: user.avatar })),
  getRailWidth: () => read(localStorage, RAIL_WIDTH_KEY),
  setRailWidth: (width) => write(localStorage, RAIL_WIDTH_KEY, String(width)),
  getRailCollapsed: () => read(localStorage, RAIL_KEY) === '1',
  setRailCollapsed: (collapsed) => write(localStorage, RAIL_KEY, collapsed ? '1' : null),
  // File manager's layout: 'list' | 'cards' | 'columns' (desktop only)
  // Cards unless another was chosen
  getFilesView: () => ['list', 'columns'].includes(read(localStorage, FILES_VIEW_KEY)) ? read(localStorage, FILES_VIEW_KEY) : 'cards',
  setFilesView: (view) => write(localStorage, FILES_VIEW_KEY, ['list', 'columns'].includes(view) ? view : null),
  // A planner's view (`id`: its widget's) picked on this device: 'calendar' | 'list', null when none was
  getPlannerView: (id) => read(localStorage, PLANNER_VIEW_KEY + id),
  setPlannerView: (id, view) => write(localStorage, PLANNER_VIEW_KEY + id, view),
  getTheme: () => read(localStorage, THEME_KEY),
  setTheme: (theme) => write(localStorage, THEME_KEY, theme),
  // Where `repo` was left: each tab keeps its own (sessionStorage, so a reload stays where that tab was), and the
  // device keeps the last one per repo (localStorage), for a new tab or app start. Read: the tab's, else the device's.
  // Nothing is kept without a repo (signed out)
  // What each main page has opened: { home, files, graph } -> trail of views (lib/views.js)
  getTrails: (repo) => {
    if (!repo) return {}
    try { return JSON.parse(read(sessionStorage, TRAILS_KEY) ?? read(localStorage, `${TRAILS_KEY}_${repo}`)) || {} } catch { return {} }
  },
  setTrails: (repo, trails) => {
    if (!repo) return
    write(sessionStorage, TRAILS_KEY, JSON.stringify(trails))
    write(localStorage, `${TRAILS_KEY}_${repo}`, JSON.stringify(trails))
  },
  // Open page (a view's id, 'files', 'graph', 'links', 'docs'…), null when unset
  getPage: (repo) => repo ? read(sessionStorage, PAGE_KEY) ?? read(localStorage, `${PAGE_KEY}_${repo}`) : null,
  setPage: (repo, page) => {
    if (!repo) return
    write(sessionStorage, PAGE_KEY, page)
    write(localStorage, `${PAGE_KEY}_${repo}`, page)
  },
  // Files recently opened in the open repo, latest first; kept on this device per repo, so Search lists them in a new session too
  getRecentFiles: () => {
    try { return JSON.parse(read(localStorage, RECENT_KEY + storage.getRepo())) || [] } catch { return [] }
  },
  addRecentFile: (path) => {
    const next = [path, ...storage.getRecentFiles().filter(p => p !== path)].slice(0, 15)
    write(localStorage, RECENT_KEY + storage.getRepo(), JSON.stringify(next))
  },
  // Repos used on this device ('owner/repo'), latest first
  getRepos: () => {
    try { return JSON.parse(read(localStorage, REPOS_KEY)) || [] } catch { return [] }
  },
  addRepo: (repo) => {
    const next = [repo, ...storage.getRepos().filter(r => r !== repo)].slice(0, 8)
    write(localStorage, REPOS_KEY, JSON.stringify(next))
  },
  // What's open in this tab, on switching repos: its page, trails, open folders and planners' picked days go (where each
  // repo was left, and recent files, are kept per repo on the device)
  clearRepoSession: () => {
    for (const key of [TRAILS_KEY, PAGE_KEY]) write(sessionStorage, key, null)
  },
  // The commits this device pushed to `repo` (their shas, latest first, the last PUSHED_MAX): Recent updates marks them ↑
  getPushed: (repo) => {
    try { return JSON.parse(read(localStorage, PUSHED_KEY + repo)) || [] } catch { return [] }
  },
  addPushed: (repo, sha) => {
    let shas = []
    try { shas = JSON.parse(read(localStorage, PUSHED_KEY + repo)) || [] } catch {}
    write(localStorage, PUSHED_KEY + repo, JSON.stringify([sha, ...shas.filter(s => s !== sha)].slice(0, PUSHED_MAX)))
  },
  // Everything tied to the signed-in account, every repo's local changes too (signing out says how many); theme stays
  clearSession: () => {
    let recents = []
    try { recents = Object.keys(localStorage).filter(key => [RECENT_KEY, PUSHED_KEY, CHANGES_KEY, REMINDERS_KEY, `${TRAILS_KEY}_`, `${PAGE_KEY}_`].some(prefix => key.startsWith(prefix))) } catch {}
    for (const key of recents) write(localStorage, key, null)
    for (const key of [TOKEN_KEY, REPO_KEY, REPOS_KEY, USER_KEY, ...Object.values(OLD_KEYS)]) write(localStorage, key, null)
    for (const key of [TRAILS_KEY, PAGE_KEY, TAB_REPO_KEY]) write(sessionStorage, key, null)
  },
}

// Separate keys let two tabs edit different files without replacing each other's snapshots.
// The original repository-wide record is read until its first successful migration.
const prefix = repo => CHANGES_KEY + repo + ':'
const parts = ['base', 'moves', 'edits', 'uploads']
function readChanges(repo) {
  const legacy = JSON.parse(localStorage.getItem(CHANGES_KEY + repo))
  const changes = { edits: {}, moves: {}, uploads: {}, base: {}, ...legacy }
  const start = prefix(repo)
  for (const key of Object.keys(localStorage)) {
    if (!key.startsWith(start)) continue
    const path = key.slice(start.length)
    const record = JSON.parse(localStorage.getItem(key))
    for (const part of parts) {
      if (record && Object.hasOwn(record, part)) changes[part][path] = record[part]
      else delete changes[part][path]
    }
  }
  return changes
}

function saveChanges(repo, next, previous) {
  const written = []
  try {
    const prev = previous ?? readChanges(repo)
    const legacy = JSON.parse(localStorage.getItem(CHANGES_KEY + repo))
    for (const path of new Set([...Object.keys(prev.base), ...Object.keys(next.base)])) {
      if (!legacy && parts.every(part => prev[part][path] === next[part][path])) continue
      const key = prefix(repo) + path
      const old = localStorage.getItem(key)
      const value = Object.hasOwn(next.base, path)
        ? JSON.stringify(Object.fromEntries(parts.map(part => [part, next[part][path]])))
        : null
      if (old === value) continue
      if (!write(localStorage, key, value)) throw new Error('Storage unavailable')
      written.push({ key, old, value })
    }
    if (legacy) localStorage.removeItem(CHANGES_KEY + repo)
    return true
  } catch {
    // Roll back a partial multi-file operation without undoing a later write by another tab.
    for (const { key, old, value } of written.reverse()) {
      if (read(localStorage, key) === value) write(localStorage, key, old)
    }
    return false
  }
}

export const localChanges = {
  get: repo => {
    try { return readChanges(repo) } catch { return null }
  },
  set: saveChanges,
  clear: repo => saveChanges(repo, { base: {}, edits: {}, moves: {}, uploads: {} }),
  others: (except, strict = false) => {
    try {
      const repos = new Set(Object.keys(localStorage).filter(key => key.startsWith(CHANGES_KEY))
        .map(key => key.slice(CHANGES_KEY.length).split(':')[0]))
      repos.delete(except)
      return [...repos].map(repo => [repo, readChanges(repo)])
    } catch (error) {
      if (strict) throw error
      return []
    }
  },
  watch: (repo, fn) => {
    let timer
    const onStorage = e => {
      if (e.storageArea !== localStorage || !(e.key === CHANGES_KEY + repo || e.key?.startsWith(prefix(repo)))) return
      // Events may already be obsolete when delivered.
      clearTimeout(timer)
      timer = setTimeout(() => {
        const current = localChanges.get(repo)
        if (current) fn(current)
      }, 0)
    }
    window.addEventListener('storage', onStorage)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('storage', onStorage)
    }
  },
}
