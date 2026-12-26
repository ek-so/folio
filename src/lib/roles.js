// What the people a repo is shared with can do in Folio, kept in the repo: `.folio/roles.json`, { "people": { "anna": "reader" } }
// by GitHub name (lower case, as GitHub's names ignore it). Whoever isn't listed is an editor; the repo's owner always is.
// It only decides how Folio behaves for them, to prevent accidental changes: GitHub still lets every collaborator write to
// the repo, outside Folio. Deleting .folio makes everyone an editor and loses nothing.

export const ROLES_PATH = '.folio/roles.json'
export const READER = 'reader'
export const EDITOR = 'editor'

const key = login => login.toLowerCase()

// { name: role } from the file's text: {} for no file (undefined), null for text that can't be read (never saved over)
export function parseRoles(text) {
  if (text === undefined) return {}
  try {
    const people = JSON.parse(text)?.people
    if (!people || typeof people !== 'object' || Array.isArray(people)) return null
    return Object.fromEntries(Object.entries(people).filter(([, role]) => role === READER).map(([login, role]) => [key(login), role]))
  } catch {
    return null
  }
}

export const serializeRoles = roles => JSON.stringify({ people: Object.fromEntries(Object.entries(roles).sort(([a], [b]) => a.localeCompare(b))) }, null, 2) + '\n'

export const roleOf = (roles, login) => Object.hasOwn(roles, key(login)) ? roles[key(login)] : EDITOR

// `roles` with `login` given `role` (an editor isn't listed)
export function withRole(roles, login, role) {
  const others = Object.fromEntries(Object.entries(roles).filter(([name]) => name !== key(login)))
  return role === EDITOR ? others : { ...others, [key(login)]: role }
}

export const isOwner = (repoName, login) => !!repoName && !!login && key(repoName.split('/')[0]) === key(login)

// Whether `login` can only read `repoName`. Until the roles are read (`roles` null), only the owner can edit: a reader
// never gets a moment to change something. Nobody signed in (just signed out) can't either
export const isReadOnly = (roles, repoName, login) => !isOwner(repoName, login) && (!roles || !login || roleOf(roles, login) === READER)

// The repo (useRepo) as a reader has it: nothing changes a file (`refuse()` says why) and nothing is pushed: Sync only
// pulls. What they changed before becoming a reader stays on their device until they discard it
export const asReader = (repo, refuse) => ({ ...repo, readOnly: true, update: refuse, sync: quiet => repo.pullChanges(quiet) })
