import { describe, expect, it } from 'bun:test'
import { projectSlug } from '../../app/Support/projects'
import { permissionsOf } from '../../app/Support/team-context'
import { roleCan, rolesFor, teamCan } from '../../app/Support/team-permissions'

describe('project slugs', () => {
  it('makes a URL-safe slug from a name', () => {
    expect(projectSlug('Product Search')).toBe('product-search')
    expect(projectSlug('  Docs & Help  ')).toBe('docs-and-help')
    expect(projectSlug('Shop (EU): v2!')).toBe('shop-eu-v2')
    expect(projectSlug('日本語')).toBe('project')
    expect(projectSlug('!!!')).toBe('project')
    expect(projectSlug('x'.repeat(300)).length).toBeLessThanOrEqual(100)
  })
})

describe('team permissions', () => {
  it('reads each permission\'s roles from the one matrix', () => {
    expect(rolesFor('keys.manage')).toEqual(['owner', 'admin', 'member'])
    expect(roleCan('viewer', 'keys.view')).toBe(true)
    expect(roleCan('viewer', 'keys.manage')).toBe(false)
    expect(roleCan('member', 'members.manage')).toBe(false)
    expect(roleCan('owner', 'members.manage')).toBe(true)
    expect(roleCan(null, 'keys.view')).toBe(false)
    expect(roleCan('stranger', 'keys.view')).toBe(false)
  })

  it('builds the route middleware for a permission', () => {
    expect(teamCan('audit.view')).toBe('team:owner,admin')
  })

  it('answers every permission for a role', () => {
    expect(permissionsOf('viewer')).toEqual({ 'projects.view': true, 'keys.view': true, 'keys.manage': false, 'projects.manage': false, 'projects.delete': false, 'clusters.manage': false, 'members.manage': false, 'settings.manage': false, 'audit.view': false, 'billing.view': false, 'billing.manage': false })
    expect(Object.values(permissionsOf('owner')).every(Boolean)).toBe(true)
  })
})
