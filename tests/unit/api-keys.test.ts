import type { KeyRules } from '../../app/Support/apiKeys'
import { describe, expect, it } from 'bun:test'
import { ALL_ACTIONS, checkKeyRules, engineActions, isKeyActive, isReplaced, KEY_ACTIONS, keyActions, keyCollections, keyOrigins, keyType, kindFor, originsFor, REPLACED_SCOPE, scopesFor, stringList } from '../../app/Support/apiKeys'

const rules = (over: Partial<KeyRules>): KeyRules => ({ type: 'scoped', actions: [], collections: [], allowedOrigins: [], allowedIps: [], ...over })
const refusal = (over: Partial<KeyRules>): string => {
  try {
    checkKeyRules(rules(over))
  }
  catch (error) {
    return (error as Error).message
  }
  return ''
}

describe('key types', () => {
  it('maps each type to the framework kind: only search-only keys are publishable', () => {
    expect(kindFor('admin')).toBe('secret')
    expect(kindFor('scoped')).toBe('secret')
    expect(kindFor('search')).toBe('publishable')
  })

  it('reads the type back from what is stored', () => {
    expect(keyType({ kind: 'secret', scopes: ['*'] })).toBe('admin')
    expect(keyType({ kind: 'secret', scopes: ['documents:write', 'collection:products'] })).toBe('scoped')
    expect(keyType({ kind: 'publishable', scopes: ['search'] })).toBe('search')
  })

  it('fills in the fixed actions of admin and search-only keys', () => {
    expect(checkKeyRules(rules({ type: 'admin' })).actions).toEqual([ALL_ACTIONS])
    expect(checkKeyRules(rules({ type: 'search' })).actions).toEqual(['search'])
    expect(checkKeyRules(rules({ type: 'search', actions: ['search'] })).actions).toEqual(['search'])
  })

  it('lets a scoped key hold any known action, and none it does not name', () => {
    expect(checkKeyRules(rules({ actions: [...KEY_ACTIONS] })).actions).toEqual([...KEY_ACTIONS])
    expect(refusal({})).toContain('at least one action')
    expect(refusal({ actions: ['documents:delete-all'] })).toContain('Unknown action')
    expect(refusal({ actions: ['*'] })).toContain('admin key')
  })

  it('gives a key the engine actions it names, and no others', () => {
    expect(engineActions(['search'])).toEqual(['documents:search'])
    expect(engineActions(['documents:read', 'usage:read'])).toEqual(['documents:get', 'documents:export'])
    expect(engineActions(['usage:read'])).toEqual([])
  })

  it('keeps every key, an admin key too, from the engine\'s keys, snapshots and dumps', () => {
    const admin = engineActions(['*'])
    expect(admin).toEqual(expect.arrayContaining(engineActions([...KEY_ACTIONS])))
    for (const action of admin)
      expect(['*', 'keys', 'snapshots', 'dumps', 'operations']).not.toContain(action.split(/[:.]/)[0]!)
  })

  it('tells a replaced key from its actions', () => {
    const scopes = ['search', 'collection:products', REPLACED_SCOPE]
    expect(isReplaced({ scopes })).toBe(true)
    expect(keyActions({ scopes })).toEqual(['search'])
    expect(isReplaced({ scopes: ['search'] })).toBe(false)
  })

  it('keeps admin keys whole and search-only keys to searching', () => {
    expect(refusal({ type: 'admin', actions: ['search'] })).toContain('every action')
    expect(refusal({ type: 'admin', collections: ['products'] })).toContain('every collection')
    expect(refusal({ type: 'search', actions: ['documents:write'] })).toContain('can only search')
    expect(refusal({ type: 'root' as never })).toContain('type must be one of')
  })
})

describe('collections', () => {
  it('accepts names and prefixes, and treats a lone * as no limit', () => {
    expect(checkKeyRules(rules({ actions: ['search'], collections: ['products', 'logs-*', 'v1-items_2'] })).collections).toEqual(['products', 'logs-*', 'v1-items_2'])
    expect(checkKeyRules(rules({ actions: ['search'], collections: ['*'] })).collections).toEqual([])
  })

  it('refuses names a collection cannot have', () => {
    for (const bad of ['pro ducts', 'v1.items', 'a*b', '**', 'products/*', ''.padEnd(200, 'x')])
      expect(refusal({ actions: ['search'], collections: [bad] })).toContain('not a valid name')
    expect(refusal({ actions: ['search'], collections: Array.from({ length: 21 }, (_, i) => `c${i}`) })).toContain('at most 20')
  })

  it('stores collection limits as scopes and reads them back', () => {
    const scopes = scopesFor({ actions: ['search', 'documents:read'], collections: ['products', 'logs-*'] })
    expect(scopes).toEqual(['search', 'documents:read', 'collection:products', 'collection:logs-*'])
    expect(keyActions({ scopes })).toEqual(['search', 'documents:read'])
    expect(keyCollections({ scopes })).toEqual(['products', 'logs-*'])
  })
})

describe('restrictions', () => {
  it('restricts search-only keys by origin and the others by IP', () => {
    expect(checkKeyRules(rules({ type: 'search', allowedOrigins: ['https://shop.example', 'http://localhost:3000', 'https://*.shop.example'] })).allowedOrigins.length).toBe(3)
    expect(refusal({ type: 'search', allowedIps: ['203.0.113.7'] })).toContain('restricted by origin')
    expect(checkKeyRules(rules({ type: 'admin', allowedIps: ['203.0.113.7', '203.0.113.0/24', '2001:db8::/32'] })).allowedIps.length).toBe(3)
    expect(refusal({ type: 'admin', allowedOrigins: ['https://shop.example'] })).toContain('restricted by IP')
  })

  it('refuses origins that are too broad or not origins', () => {
    for (const bad of ['*', 'null', 'shop.example', 'ftp://shop.example', 'https://shop.example/path', 'https://user:pw@shop.example', 'https://*.com'])
      expect(refusal({ type: 'search', allowedOrigins: [bad] })).toContain('rigin')
  })

  it('refuses a wildcard over a public suffix, where anyone can register a subdomain', () => {
    for (const bad of ['https://*.co.uk', 'https://*.com.au', 'https://*.github.io', 'https://*.vercel.app', 'https://*.pages.dev'])
      expect(refusal({ type: 'search', allowedOrigins: [bad] })).toContain('public suffix')
    for (const good of ['https://*.shop.co.uk', 'https://*.acme.github.io', 'https://*.example.com'])
      expect(checkKeyRules(rules({ type: 'search', allowedOrigins: [good] })).allowedOrigins).toEqual([good])
  })

  it('refuses addresses that are not addresses', () => {
    for (const bad of ['not-an-ip', '300.1.1.1', '203.0.113.0/33', '2001:db8::/129'])
      expect(refusal({ type: 'admin', allowedIps: [bad] })).toContain('not a valid IPv4/IPv6')
  })

  it('stores "any origin" as the framework\'s wildcard and shows it as no limit', () => {
    expect(originsFor({ type: 'search', allowedOrigins: [] })).toEqual(['*'])
    expect(originsFor({ type: 'search', allowedOrigins: ['https://shop.example'] })).toEqual(['https://shop.example'])
    expect(originsFor({ type: 'admin', allowedOrigins: [] })).toEqual([])
    expect(keyOrigins({ allowedOrigins: ['*'] })).toEqual([])
    expect(keyOrigins({ allowedOrigins: ['https://shop.example'] })).toEqual(['https://shop.example'])
  })
})

describe('helpers', () => {
  it('reads a list from an array or a comma-separated string, without blanks or repeats', () => {
    expect(stringList(['a', ' b ', '', 'a'])).toEqual(['a', 'b'])
    expect(stringList('a, b,,a')).toEqual(['a', 'b'])
    expect(stringList(undefined)).toEqual([])
    expect(stringList(42)).toEqual([])
  })

  it('counts a key as active until it is revoked or expires', () => {
    const now = new Date('2026-12-16T12:00:00Z')
    expect(isKeyActive({ revokedAt: null, expiresAt: null }, now)).toBe(true)
    expect(isKeyActive({ revokedAt: new Date(), expiresAt: null }, now)).toBe(false)
    expect(isKeyActive({ revokedAt: null, expiresAt: new Date('2026-12-16T11:59:59Z') }, now)).toBe(false)
    expect(isKeyActive({ revokedAt: null, expiresAt: new Date('2026-12-17T00:00:00Z') }, now)).toBe(true)
  })
})
