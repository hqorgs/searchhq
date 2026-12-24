import type { KeyRules } from '../../app/Support/apiKeys'
import { describe, expect, it } from 'bun:test'
import { ALL_ACTIONS, checkKeyRules, engineRole, isKeyActive, KEY_ACTIONS, keyActions, keyAllowsCollection, keyCan, keyCollections, keyOrigins, keyType, kindFor, originsFor, scopesFor, stringList } from '../../app/Support/apiKeys'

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

  it('names the actions that come with the ones chosen', () => {
    expect(refusal({ actions: ['documents:read'] })).toContain('search, collections:read, documents:write')
    expect(refusal({ actions: ['collections:read'] })).toContain('add it to')
    expect(refusal({ actions: ['search', 'collections:read', 'documents:read', 'documents:write', 'synonyms:write'] })).toContain('collections:write')
    expect(checkKeyRules(rules({ actions: ['usage:read'] })).actions).toEqual(['usage:read'])
  })

  it('maps actions to the engine\'s roles', () => {
    expect(engineRole(['*'])).toBe('admin')
    expect(engineRole([...KEY_ACTIONS])).toBe('admin')
    expect(engineRole(['search', 'collections:read', 'documents:read', 'documents:write'])).toBe('write')
    expect(engineRole(['search', 'usage:read'])).toBe('search')
    expect(engineRole(['usage:read', 'keys:manage'])).toBeNull()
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

  it('matches a collection by name or by prefix', () => {
    const key = { scopes: ['search', 'collection:products', 'collection:logs-*'] }
    expect(keyAllowsCollection(key, 'products')).toBe(true)
    expect(keyAllowsCollection(key, 'products-eu')).toBe(false)
    expect(keyAllowsCollection(key, 'logs-2026')).toBe(true)
    expect(keyAllowsCollection(key, 'orders')).toBe(false)
    expect(keyAllowsCollection({ scopes: ['search'] }, 'anything')).toBe(true)
  })

  it('answers whether a key may do an action on a collection', () => {
    const scoped = { scopes: ['documents:write', 'collection:products'] }
    expect(keyCan(scoped, 'documents:write', 'products')).toBe(true)
    expect(keyCan(scoped, 'documents:write', 'orders')).toBe(false)
    expect(keyCan(scoped, 'search', 'products')).toBe(false)
    expect(keyCan({ scopes: ['*'] }, 'keys:manage')).toBe(true)
    expect(keyCan({ scopes: ['*'] }, 'collections:write', 'anything')).toBe(true)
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
