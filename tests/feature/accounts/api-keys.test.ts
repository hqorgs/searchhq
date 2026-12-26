import type { Person } from '../../fixtures/accounts'
import { beforeAll, describe, expect, it } from 'bun:test'
import { clearApiKeyCache, verifyApiKey } from '@stacksjs/auth'
import { config } from '@stacksjs/config'
import { db } from '@stacksjs/database'
import { actingAs } from '@stacksjs/testing'
import { refreshDatabase } from '@stacksjs/testing/database'
import { memKeys } from '../../../app/Support/pool/memory'
import { owner } from '../../fixtures/accounts'

let alice: Person
let bob: Person
let project: string

interface Key { id: string, key: string, hint: string, type: string, actions: string[], collections: string[], allowedOrigins: string[], allowedIps: string[], expiresAt: string | null }

/** A request carrying `key` the way a client sends it. */
const keyed = (key: string, origin?: string) => new Request('http://localhost/', { headers: { 'X-SearchHQ-Key': key, ...(origin ? { Origin: origin } : {}) } })

const keysUrl = () => `/api/projects/${project}/keys`
const create = (body: Record<string, unknown>) => actingAs(alice).post(keysUrl(), body)
async function created(body: Record<string, unknown>): Promise<Key> {
  const res = await create(body)
  expect(res.status).toBe(201)
  return (await res.json<{ data: Key }>()).data
}

const INDEXING = ['search', 'collections:read', 'documents:read', 'documents:write']

/** With an engine that cannot hold a key to IP addresses. */
async function withoutIpLimits<T>(work: () => Promise<T>): Promise<T> {
  const before = config.searchhq.pool.enforcesKeyLimits
  config.searchhq.pool.enforcesKeyLimits = { origins: true, ips: false }
  try {
    return await work()
  }
  finally {
    config.searchhq.pool.enforcesKeyLimits = before
  }
}

describe('API keys', () => {
  beforeAll(async () => {
    await refreshDatabase()
    alice = (await owner('Alice')).user
    bob = (await owner('Bob')).user
    const res = await actingAs(alice).post('/api/projects', { name: 'Storefront' })
    project = (await res.json<{ data: { uuid: string } }>()).data.uuid
  }, 60_000)

  it('shows a new admin key once, prefixed, and stores only its hash and hint', async () => {
    const data = await created({ name: 'Server', type: 'admin' })
    expect(data.key.startsWith('searchhq_sk_')).toBe(true)
    const secret = data.key.slice('searchhq_sk_'.length)
    expect(data.hint).toBe(`searchhq_sk_${secret.slice(0, 4)}…${secret.slice(-4)}`)
    expect(data).toMatchObject({ type: 'admin', actions: ['*'], collections: [] })

    const rows = await db.unsafe('SELECT * FROM api_keys').execute() as unknown as Array<Record<string, unknown>>
    expect(JSON.stringify(rows)).not.toContain(data.key)

    const list = await (await actingAs(alice).get(keysUrl())).json<{ data: Array<Record<string, unknown>> }>()
    expect(JSON.stringify(list)).not.toContain(data.key)
    expect(list.data.find(k => k.id === data.id)).toMatchObject({ hint: data.hint, type: 'admin' })

    // An admin key holds every action.
    expect((await verifyApiKey(keyed(data.key), { scopes: ['collections:write', 'usage:read'] })).ok).toBe(true)
  })

  it('makes search-only keys publishable: they search and nothing else', async () => {
    const data = await created({ name: 'Browser', type: 'search' })
    expect(data.key.startsWith('searchhq_pk_')).toBe(true)
    expect(data).toMatchObject({ type: 'search', actions: ['search'], allowedOrigins: [] })
    expect((await verifyApiKey(keyed(data.key, 'https://shop.example'), { scopes: ['search'] })).ok).toBe(true)
    expect(await verifyApiKey(keyed(data.key, 'https://shop.example'), { scopes: ['documents:write'] })).toMatchObject({ ok: false, status: 403, reason: 'scope' })

    expect((await create({ name: 'Too much', type: 'search', actions: ['documents:write'] })).status).toBe(422)
    expect((await create({ name: 'By IP', type: 'search', allowed_ips: ['203.0.113.7'] })).status).toBe(422)
  })

  it('refuses IP limits while the pool cannot enforce them', () => withoutIpLimits(async () => {
    expect((await create({ name: 'Office', type: 'admin', allowed_ips: ['203.0.113.7'] })).status).toBe(422)
    expect((await create({ name: 'Shop', type: 'search', allowed_origins: ['https://shop.example'] })).status).toBe(201)
  }))

  it('hands a key\'s IP limits to the engine', async () => {
    const allowed = ['203.0.113.7', '198.51.100.0/24', '2001:db8::/32']
    const data = await created({ name: 'Office', type: 'admin', allowed_ips: allowed })
    expect(data.allowedIps).toEqual(allowed)
    expect([...memKeys.values()].find(({ key }) => key === data.key)!.allowedIps).toEqual(allowed)
  })

  it('keeps an origin as a browser sends it, and hands it to the engine', async () => {
    const data = await created({ name: 'Written oddly', type: 'search', allowed_origins: ['HTTPS://Shop.Example:443/', 'https://shop.example', 'https://*.Shop.example/', 'http://localhost:3000', 'https://bücher.example'] })
    const kept = ['https://shop.example', 'https://*.shop.example', 'http://localhost:3000', 'https://xn--bcher-kva.example']
    expect(data.allowedOrigins).toEqual(kept)
    expect([...memKeys.values()].find(({ key }) => key === data.key)!.allowedOrigins).toEqual(kept)
    for (const origin of ['https://a.*.example.com', 'https://shop.example,https://evil.example', 'https://*.co.uk'])
      expect([origin, (await create({ name: 'Odd', type: 'search', allowed_origins: [origin, 'https://ok.example'] })).status]).toEqual([origin, 422])
    expect((await create({ name: 'Many', type: 'search', allowed_origins: Array.from({ length: 101 }, (_, n) => `https://s${n}.example`) })).status).toBe(422)
  })

  it('limits a search-only key to its origins and collections', async () => {
    const data = await created({ name: 'Shop', type: 'search', allowed_origins: ['https://shop.example', 'https://*.shop.example'], collections: ['products', 'articles-*'] })
    expect(data).toMatchObject({ allowedOrigins: ['https://shop.example', 'https://*.shop.example'], collections: ['products', 'articles-*'] })
    expect((await verifyApiKey(keyed(data.key, 'https://shop.example'), { scopes: ['search'] })).ok).toBe(true)
    expect((await verifyApiKey(keyed(data.key, 'https://eu.shop.example'), { scopes: ['search'] })).ok).toBe(true)
    expect(await verifyApiKey(keyed(data.key, 'https://evil.example'), { scopes: ['search'] })).toMatchObject({ ok: false, status: 403, reason: 'origin' })
    // A collection limit is a scope the key holds, and one it lacks is refused.
    expect((await verifyApiKey(keyed(data.key, 'https://shop.example'), { scopes: ['search', 'collection:products'] })).ok).toBe(true)
    expect(await verifyApiKey(keyed(data.key, 'https://shop.example'), { scopes: ['search', 'collection:orders'] })).toMatchObject({ ok: false, reason: 'scope' })

    expect((await create({ name: 'Wide', type: 'search', allowed_origins: ['*'] })).status).toBe(422)
    expect((await create({ name: 'Path', type: 'search', allowed_origins: ['https://shop.example/checkout'] })).status).toBe(422)
  })

  it('gives a scoped key only the actions and collections it names', async () => {
    const data = await created({ name: 'Indexer', type: 'scoped', actions: INDEXING, collections: ['products'], allowed_ips: ['203.0.113.0/24'] })
    expect(data.key.startsWith('searchhq_sk_')).toBe(true)
    expect(data).toMatchObject({ type: 'scoped', actions: INDEXING, collections: ['products'], allowedIps: ['203.0.113.0/24'] })

    expect((await create({ name: 'Nothing', type: 'scoped' })).status).toBe(422)
    expect((await create({ name: 'Unknown', type: 'scoped', actions: ['drop:everything'] })).status).toBe(422)
    expect((await create({ name: 'Star', type: 'scoped', actions: ['*'] })).status).toBe(422)
    expect((await create({ name: 'Bad collection', type: 'scoped', actions: ['search'], collections: ['pro ducts'] })).status).toBe(422)
    expect((await create({ name: 'Bad IP', type: 'scoped', actions: ['search'], allowed_ips: ['not-an-ip'] })).status).toBe(422)
    expect((await create({ name: 'By origin', type: 'scoped', actions: ['search'], allowed_origins: ['https://shop.example'] })).status).toBe(422)
  })

  it('refuses an unknown type, a missing name and an expiry in the past', async () => {
    expect((await create({ name: 'Odd', type: 'root' })).status).toBe(422)
    expect((await create({ name: '', type: 'admin' })).status).toBe(422)
    expect((await create({ name: 'Narrow admin', type: 'admin', actions: ['search'] })).status).toBe(422)
    expect((await create({ name: 'Old', type: 'admin', expires_at: '2020-01-01T00:00:00Z' })).status).toBe(422)
    const expiring = await created({ name: 'Expiring', type: 'admin', expires_at: new Date(Date.now() + 86_400_000).toISOString() })
    expect(new Date(expiring.expiresAt!).getTime()).toBeGreaterThan(Date.now())
  })

  it('renames a key, and says to rotate it to change what it may do', async () => {
    const data = await created({ name: 'Narrow', type: 'scoped', actions: ['search'], collections: ['logs-*'] })
    // Sending what the key already has is not a change.
    const res = await actingAs(alice).patch(`${keysUrl()}/${data.id}`, { name: 'Logs', actions: ['search'], collections: ['logs-*'] })
    expect(res.status).toBe(200)
    expect((await res.json<{ data: Key }>()).data).toMatchObject({ name: 'Logs', actions: ['search'], collections: ['logs-*'] })
    for (const change of [{ actions: ['usage:read'] }, { actions: ['*'] }, { collections: [] }, { collections: ['products'] }])
      expect((await actingAs(alice).patch(`${keysUrl()}/${data.id}`, change)).status).toBe(409)
  })

  it('rotates to other actions and collections, never to another type', async () => {
    const data = await created({ name: 'Growing', type: 'scoped', actions: ['search'], collections: ['logs-*'] })
    expect((await actingAs(alice).post(`${keysUrl()}/${data.id}/rotate`, { actions: ['*'] })).status).toBe(422)
    const res = await actingAs(alice).post(`${keysUrl()}/${data.id}/rotate`, { actions: INDEXING, collections: [] })
    expect(res.status).toBe(201)
    expect((await res.json<{ data: Key }>()).data).toMatchObject({ name: 'Growing', type: 'scoped', actions: INDEXING, collections: [] })
  })

  it('changes a search-only key\'s origins by rotating it, as the engine cannot change them', async () => {
    const limited = await created({ name: 'Was limited', type: 'search', allowed_origins: ['https://shop.example'] })
    for (const allowed_origins of [[], ['https://other.example']])
      expect((await actingAs(alice).patch(`${keysUrl()}/${limited.id}`, { allowed_origins })).status).toBe(409)
    const renamed = await actingAs(alice).patch(`${keysUrl()}/${limited.id}`, { name: 'Still limited', allowed_origins: ['https://shop.example'] })
    expect((await renamed.json<{ data: Key }>()).data).toMatchObject({ name: 'Still limited', allowedOrigins: ['https://shop.example'] })

    const res = await actingAs(alice).post(`${keysUrl()}/${limited.id}/rotate`, { allowed_origins: [] })
    expect(res.status).toBe(201)
    const data = (await res.json<{ data: Key }>()).data
    expect(data.allowedOrigins).toEqual([])
    clearApiKeyCache()
    expect((await verifyApiKey(keyed(data.key, 'https://anywhere.example'), { scopes: ['search'] })).ok).toBe(true)
  })

  it('files each key change in the audit log, with the hint and never the key', async () => {
    const data = await created({ name: 'Audited', type: 'scoped', actions: ['search'] })
    await actingAs(alice).patch(`${keysUrl()}/${data.id}`, { name: 'Audited twice' })
    const log = await (await actingAs(alice).get('/api/audit-log?action=api_key.*&limit=100')).json<{ data: Array<{ action: string, properties: Record<string, unknown>, changes: Record<string, unknown> | null, actor: { user_id: number, name: string } }> }>()
    const mine = log.data.filter(entry => entry.properties?.key === data.id)
    expect(mine.map(entry => entry.action).sort()).toEqual(['api_key.created', 'api_key.updated'])
    expect(mine.find(entry => entry.action === 'api_key.updated')!.changes).toEqual({ name: { from: 'Audited', to: 'Audited twice' } })
    expect(mine[0]!.actor).toMatchObject({ user_id: alice.id, name: 'Alice' })
    expect(mine[0]!.properties).toMatchObject({ hint: data.hint, type: 'scoped', project })
    expect(JSON.stringify(log)).not.toContain(data.key)
  })

  it('rotates with an overlap: both keys work, the old one only until the overlap ends', async () => {
    const old = await created({ name: 'Rotating', type: 'scoped', actions: INDEXING, collections: ['products'] })
    const res = await actingAs(alice).post(`${keysUrl()}/${old.id}/rotate`)
    expect(res.status).toBe(201)
    const fresh = (await res.json<{ data: Key & { previousKeyValidUntil: string } }>()).data
    expect(fresh).toMatchObject({ type: 'scoped', actions: INDEXING, collections: ['products'] })
    expect(fresh.key).not.toBe(old.key)
    clearApiKeyCache()
    expect((await verifyApiKey(keyed(old.key))).ok).toBe(true)
    expect((await verifyApiKey(keyed(fresh.key))).ok).toBe(true)
    const until = new Date(fresh.previousKeyValidUntil).getTime()
    expect(until - Date.now()).toBeGreaterThan(config.searchhq.keys.rotationOverlapSeconds * 1000 - 60_000)
    const listed = (await (await actingAs(alice).get(keysUrl())).json<{ data: Array<{ id: string, expiresAt: string | null }> }>()).data
    expect(new Date(listed.find(k => k.id === old.id)!.expiresAt!).getTime()).toBeLessThanOrEqual(until + 1000)

    expect((await actingAs(alice).post(`${keysUrl()}/${fresh.id}/rotate`, { overlap_seconds: 17 })).status).toBe(422)
    const immediate = await actingAs(alice).post(`${keysUrl()}/${fresh.id}/rotate`, { overlap_seconds: 0 })
    expect(immediate.status).toBe(201)
    clearApiKeyCache()
    expect(await verifyApiKey(keyed(fresh.key))).toMatchObject({ ok: false, reason: 'revoked' })
  })

  it('counts only active keys toward the per-project limit', async () => {
    const before = config.searchhq.keys.maxPerProject
    const res = await actingAs(alice).post('/api/projects', { name: 'Key Limit' })
    const limited = (await res.json<{ data: { uuid: string } }>()).data.uuid
    const make = (name: string) => actingAs(alice).post(`/api/projects/${limited}/keys`, { name, type: 'admin' })
    try {
      config.searchhq.keys.maxPerProject = 2
      const first = (await (await make('One')).json<{ data: { id: string } }>()).data
      expect((await make('Two')).status).toBe(201)
      expect((await make('Three')).status).toBe(409)
      expect((await actingAs(alice).post(`/api/projects/${limited}/keys/${first.id}/rotate`)).status).toBe(409)

      // A key whose expiry has passed (a rotated key once its overlap ends) no longer counts.
      await db.updateTable('api_keys').set({ expires_at: '2020-01-01 00:00:00' } as never).where('uuid', '=', first.id).execute()
      expect((await make('Three')).status).toBe(201)
      expect((await make('Four')).status).toBe(409)
    }
    finally {
      config.searchhq.keys.maxPerProject = before
    }
  })

  it('revokes a key, which then stops working', async () => {
    const data = await created({ name: 'Doomed', type: 'admin' })
    expect((await actingAs(alice).post(`${keysUrl()}/${data.id}/revoke`)).status).toBe(200)
    expect(await verifyApiKey(keyed(data.key))).toMatchObject({ ok: false, status: 401, reason: 'revoked' })
    expect((await actingAs(alice).patch(`${keysUrl()}/${data.id}`, { name: 'Back' })).status).toBe(409)
    expect((await actingAs(alice).post(`${keysUrl()}/${data.id}/rotate`)).status).toBe(409)
  })

  it('keeps another team out with 404, never 403', async () => {
    const data = await created({ name: 'Private', type: 'admin' })
    expect((await actingAs(bob).get(keysUrl())).status).toBe(404)
    expect((await actingAs(bob).post(keysUrl(), { name: 'Theirs', type: 'admin' })).status).toBe(404)
    expect((await actingAs(bob).post(`${keysUrl()}/${data.id}/revoke`)).status).toBe(404)
    expect((await actingAs(bob).patch(`${keysUrl()}/${data.id}`, { name: 'Mine' })).status).toBe(404)
  })

  it('revokes every key when the project is archived', async () => {
    // A project of its own: the other tests make keys in the shared one.
    const { data: { uuid } } = await (await actingAs(alice).post('/api/projects', { name: 'Closing' })).json<{ data: { uuid: string } }>()
    const url = `/api/projects/${uuid}`
    const { data } = await (await actingAs(alice).post(`${url}/keys`, { name: 'Last', type: 'admin' })).json<{ data: Key }>()
    expect((await verifyApiKey(keyed(data.key))).ok).toBe(true)
    expect((await actingAs(alice).post(`${url}/archive`)).status).toBe(200)
    expect(await verifyApiKey(keyed(data.key))).toMatchObject({ ok: false, reason: 'revoked' })
    expect((await actingAs(alice).post(`${url}/keys`, { name: 'After', type: 'admin' })).status).toBe(409)
  })
})
