import { describe, it, expect, vi } from 'vitest'
import { parseRoles, serializeRoles, roleOf, withRole, isReadOnly, asReader, READER, EDITOR } from './roles.js'

describe('roles', () => {
  it('reads and writes the file, and never takes an unreadable one for an empty one', () => {
    expect(parseRoles(undefined)).toEqual({})
    expect(parseRoles('{"people":{"Anna":"reader","bo":"boss"}}')).toEqual({ anna: READER })
    expect(parseRoles('oops')).toBeNull()
    expect(parseRoles('{"people":[]}')).toBeNull()
    expect(parseRoles(serializeRoles({ bo: READER, anna: READER }))).toEqual({ anna: READER, bo: READER })
  })

  it('gives and takes back a role, whatever the case of the name', () => {
    const roles = withRole({}, 'Anna', READER)
    expect(roleOf(roles, 'aNNa')).toBe(READER)
    expect(roleOf(roles, 'constructor')).toBe(EDITOR)
    expect(withRole(roles, 'ANNA', EDITOR)).toEqual({})
  })

  it('never locks the owner out, and lets no one else edit until the roles are read', () => {
    expect(isReadOnly({ kate: READER }, 'Kate/notes', 'kate')).toBe(false)
    expect(isReadOnly(null, 'kate/notes', 'kate')).toBe(false)
    expect(isReadOnly(null, 'kate/notes', 'anna')).toBe(true)
    expect(isReadOnly({ anna: READER }, 'kate/notes', 'Anna')).toBe(true)
    expect(isReadOnly({}, 'kate/notes', 'anna')).toBe(false)
    expect(isReadOnly({}, null, undefined)).toBe(true) // just signed out
  })

  it('refuses a reader\'s changes and only pulls', () => {
    const repo = { update: vi.fn(), sync: vi.fn(), pullChanges: vi.fn() }
    const refuse = vi.fn()
    const reader = asReader(repo, refuse)
    reader.update(ch => ch)
    reader.sync(true)
    expect(refuse).toHaveBeenCalledOnce()
    expect(repo.pullChanges).toHaveBeenCalledWith(true)
    expect(repo.update).not.toHaveBeenCalled()
    expect(repo.sync).not.toHaveBeenCalled()
  })
})
