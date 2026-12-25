import { createContext, useContext } from 'react'
import { ROLES_PATH, parseRoles, serializeRoles, roleOf, withRole, isOwner, isReadOnly } from '../lib/roles.js'
import { useConfigFile } from './useConfigFile.js'

// The roles of the people the repo is shared with (lib/roles.js), from the config (hooks/useConfig.js), for the signed-in
// `login`: `readOnly` (they're a reader, or it isn't known yet), `isOwner` (only the owner gives roles), `listed` (the names
// that have one), `roleOf(login)`, `canEdit` (read and readable, so it's never overwritten), and `set(login, role)`, a change for `update`.
export function useRoles(config, repoName, login) {
  const { value: roles, change } = useConfigFile(config, ROLES_PATH, parseRoles, serializeRoles)
  return {
    readOnly: isReadOnly(roles, repoName, login),
    isOwner: isOwner(repoName, login),
    listed: Object.keys(roles ?? {}),
    roleOf: name => roleOf(roles ?? {}, name),
    canEdit: !!roles,
    set: (name, role) => change(now => withRole(now, name, role)),
  }
}

// Whether the signed-in person can only read this repo: what offers a change isn't shown then (App gives it)
export const ReadOnlyContext = createContext(false)
export const useReadOnly = () => useContext(ReadOnlyContext)
