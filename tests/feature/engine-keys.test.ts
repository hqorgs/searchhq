import type { EngineNode } from '../fixtures/engine'
import type { Person } from '../fixtures/accounts'
import { existsSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { listApiKeys, revokeApiKey, updateApiKey } from '@stacksjs/auth'
import { config } from '@stacksjs/config'
import { db, sqlDateTime } from '@stacksjs/database'
import { actingAs } from '@stacksjs/testing'
import { refreshDatabase } from '@stacksjs/testing/database'
import PoolNamespace from '../../app/Models/PoolNamespace'
import Project from '../../app/Models/Project'
import { run } from '../../app/Billing/sql'
import { syncPoolUsage } from '../../app/Billing/usage-sync'
import { KEY_ACTIONS, projectOwner } from '../../app/Support/apiKeys'
import { clearOpsAlerts, listRecentOpsAlerts } from '../../app/Support/opsAlerts'
import { reconcileEngineKeys } from '../../app/Support/projectKeys'
import { configurePoolRuntime, listEngineKeys, poolHealth, provisionPendingNamespaces, provisionProjectNamespace, resetMemoryPool } from '../../app/Support/zigSearchPool'
import { owner } from '../fixtures/accounts'
import { ENGINE_BIN, startEngine } from '../fixtures/engine'

/** Keys made in the dashboard, used the way a customer does: straight against the engine. */
describe.skipIf(!ENGINE_BIN)('customer keys on a real engine', () => {
  let node: EngineNode
  let alice: Person
  let project: any
  const keysUrl = () => `/api/projects/${project.uuid}/keys`

  const make = async (body: Record<string, unknown>) => {
    const res = await actingAs(alice).post(keysUrl(), { name: 'Key', ...body })
    expect(res.status).toBe(201)
    return (await res.json<any>()).data as { id: string, key: string }
  }
  const call = async (key: string, path: string, init: RequestInit = {}) => {
    const res = await fetch(`${node.publicUrl}${path}`, { ...init, headers: { 'Authorization': `Bearer ${key}`, 'Content-Type': 'application/json', ...init.headers as Record<string, string> } })
    await res.arrayBuffer()
    return res.status
  }
  const search = (key: string, collection = 'products') => call(key, `/v1/collections/${collection}/search`, { method: 'POST', body: '{"q":"red"}' })
  const read = (key: string) => call(key, '/v1/collections/products/documents/1')
  const write = (key: string) => call(key, '/v1/collections/products/documents', { method: 'POST', body: '{"id":"2","title":"Blue"}' })
  const drop = (key: string) => call(key, '/v1/collections/missing', { method: 'DELETE' })

  beforeAll(async () => {
    await refreshDatabase()
    resetMemoryPool()
    node = await startEngine({ split: true })
    configurePoolRuntime(node)
    const a = await owner('Alice')
    alice = a.user
    const created = await (await actingAs(alice).post('/api/projects', { name: 'Shop' })).json<any>()
    project = await Project.where('uuid', created.data.uuid).first()
    await provisionProjectNamespace(project, 'growth')
    // A faster plan makes the project a new key of its own; the slower one goes.
    expect(await reconcileEngineKeys(0)).toEqual({ dropped: 1, lost: 0, failed: 0 })
    for (const name of ['products', 'orders'])
      expect((await actingAs(alice).post(`/api/projects/${project.uuid}/collections`, { name, fields: ['title'] })).status).toBe(201)
    await actingAs(alice).post(`/api/projects/${project.uuid}/collections/products/documents`, { documents: [{ id: '1', title: 'Red' }] })
  }, 60_000)

  afterAll(async () => {
    configurePoolRuntime(null)
    await node.stop()
  })

  it('lets each kind of key do what the dashboard says, and no more', async () => {
    const searching = (await make({ type: 'search' })).key
    expect([await search(searching), await read(searching), await write(searching), await drop(searching)]).toEqual([200, 403, 403, 403])

    const indexing = (await make({ type: 'scoped', actions: ['search', 'collections:read', 'documents:read', 'documents:write'] })).key
    expect([await search(indexing), await read(indexing), await write(indexing), await drop(indexing)]).toEqual([200, 200, 200, 403])

    const admin = (await make({ type: 'admin' })).key
    expect([await search(admin), await read(admin), await write(admin), await drop(admin)]).toEqual([200, 200, 200, 404])

    const reading = (await make({ type: 'scoped', actions: ['documents:read'] })).key
    expect([await search(reading), await read(reading), await write(reading), await drop(reading)]).toEqual([403, 200, 403, 403])

    const writing = (await make({ type: 'scoped', actions: ['documents:write'] })).key
    expect([await search(writing), await read(writing), await write(writing), await drop(writing)]).toEqual([403, 403, 200, 403])

    const usage = (await make({ type: 'scoped', actions: ['usage:read'] })).key
    expect(await search(usage)).toBe(401)
  })

  it('lets a key with every action manage search, through each API, but never keys', async () => {
    const other = await make({ type: 'search' })
    const all = (await make({ type: 'scoped', actions: [...KEY_ACTIONS] })).key
    const json = (method: string, body?: unknown) => ({ method, body: body === undefined ? undefined : JSON.stringify(body) })
    expect(await call(all, '/collections', json('POST', { name: 'made', fields: [{ name: 'title', type: 'string' }] }))).toBe(201)
    expect(await call(all, '/collections/made', json('PATCH', { fields: [{ name: 'price', type: 'int32' }] }))).toBe(200)
    expect(await call(all, '/collections/made/documents', json('POST', { id: '1', title: 'Red', price: 3 }))).toBe(201)
    expect(await call(all, '/collections/made/documents/export')).toBe(200)
    expect(await call(all, '/synonym_sets/made', json('PUT', { items: [{ id: 'a', synonyms: ['red', 'crimson'] }] }))).toBe(200)
    expect(await call(all, '/curation_sets/made', json('PUT', { items: [{ id: 'a', rule: { query: 'red', match: 'exact' }, excludes: [{ id: '1' }] }] }))).toBe(200)
    expect(await call(all, '/aliases/current', json('PUT', { collection_name: 'made' }))).toBe(200)
    expect(await call(all, '/indexes/made/settings')).toBe(200)
    expect(await call(all, '/collections/made', json('DELETE'))).toBe(200)

    expect(await call(all, '/keys')).toBe(403)
    expect(await call(all, '/keys', json('POST', { actions: ['documents:search'], collections: ['*'] }))).toBe(403)
    const id = (await listEngineKeys()).at(-1)!.id
    expect(await call(all, `/keys/${id}`, json('DELETE'))).toBe(403)
    expect(await search(other.key)).toBe(200)
  })

  it('gives an admin key every collection task, and no way to copy the project or make keys', async () => {
    const admin = (await make({ type: 'admin' })).key
    const post = (path: string, body: unknown = {}) => call(admin, path, { method: 'POST', body: JSON.stringify(body) })
    for (const path of ['/snapshots', '/dumps', '/operations/snapshot?snapshot_path=x', '/v1/collections/products/snapshot'])
      expect([path, [401, 403, 404, 405].includes(await post(path))]).toEqual([path, true])
    expect(existsSync(join(node.dataDir, '.snapshots'))).toBe(false)
    expect(await call(admin, '/keys')).toBe(403)
    expect(await post('/keys', { actions: ['*'], collections: ['*'] })).toBe(403)
    for (const path of ['/tasks', '/stats', '/indexes', '/collections', '/aliases', '/synonym_sets', '/curation_sets', '/presets', '/stopwords', '/v1/collections'])
      expect([path, await call(admin, path)]).toEqual([path, 200])
  })

  it('makes one successor of two rotations at once', async () => {
    const { id } = await make({ type: 'search' })
    const rotate = () => actingAs(alice).post(`${keysUrl()}/${id}/rotate`, {})
    expect((await Promise.all([rotate(), rotate()])).map(res => res.status).sort()).toEqual([201, 409])
  })

  it('renews the life of a rotated key', async () => {
    const day = 86_400_000
    const { id } = await make({ type: 'search', expires_at: new Date(Date.now() + 30 * day).toISOString() })
    run('UPDATE api_keys SET created_at = ?, expires_at = ? WHERE uuid = ?', [sqlDateTime(new Date(Date.now() - 88 * day)), sqlDateTime(new Date(Date.now() + 2 * day)), id])
    const { data } = await (await actingAs(alice).post(`${keysUrl()}/${id}/rotate`, {})).json<any>()
    expect(Math.round((Date.parse(data.expiresAt) - Date.now()) / day)).toBe(90)
  })

  it('refuses what it would otherwise ignore', async () => {
    const status = async (body: Record<string, unknown>) => (await actingAs(alice).post(keysUrl(), { name: 'Key', type: 'search', ...body })).status
    expect(await status({ collection: ['products'] })).toBe(422)
    expect(await status({ expiresAt: '2030-01-01' })).toBe(422)
    for (const expires_at of ['2031-02-31', ['2030-01-01'], '+275000-01-01', 'tomorrow', '2020-01-01'])
      expect([expires_at, await status({ expires_at })]).toEqual([expires_at, 422])
    expect(await status({ name: '\u200B' })).toBe(422)
    expect(await status({ name: 'a\u0000b' })).toBe(422)
    const { id } = await make({ type: 'search' })
    expect((await actingAs(alice).patch(`${keysUrl()}/${id}`, { expires_at: '2030-01-01' })).status).toBe(409)
    expect((await actingAs(alice).patch(`${keysUrl()}/${id}`, { name: 'Renamed', expires_at: null })).status).toBe(200)
  })

  it('limits a key to its collections, by name or prefix', async () => {
    const named = (await make({ type: 'search', collections: ['products'] })).key
    expect([await search(named), await search(named, 'orders')]).toEqual([200, 403])
    const prefix = (await make({ type: 'search', collections: ['ord*'] })).key
    expect([await search(prefix), await search(prefix, 'orders')]).toEqual([403, 200])
  })

  it('accepts the headers the docs name, on all three APIs', async () => {
    const { key } = await make({ type: 'search' })
    const status = async (path: string, headers: Record<string, string>, body?: string) => (await fetch(`${node.publicUrl}${path}`, { method: body ? 'POST' : 'GET', headers, body })).status
    expect(await status('/v1/collections/products/search', { 'X-API-Key': key }, '{"q":"red"}')).toBe(200)
    expect(await status('/collections/products/documents/search?q=red&query_by=title', { 'X-TYPESENSE-API-KEY': key })).toBe(200)
    expect(await status('/indexes/products/search', { 'Authorization': `Bearer ${key}`, 'Content-Type': 'application/json' }, '{"q":"red"}')).toBe(200)
  })

  it('holds a search-only key to the origins it is limited to', async () => {
    const { key } = await make({ type: 'search', allowed_origins: ['https://Shop.example/', 'https://*.shop.example'] })
    const from = (origin?: string) => call(key, '/v1/collections/products/search?q=red', { headers: origin ? { Origin: origin } : {} })
    expect(await from('https://shop.example')).toBe(200)
    expect(await from('https://eu.shop.example')).toBe(200)
    for (const origin of ['https://evil.example', 'http://shop.example', 'https://shop.example.evil.example', undefined])
      expect([origin, await from(origin)]).toEqual([origin, 403])
  })

  it('holds a key to the IP addresses it is limited to', async () => {
    const { key } = await make({ type: 'scoped', actions: ['search'], allowed_ips: ['203.0.113.0/24', '2001:db8::/32'] })
    // The proxy in front names the visitor as the last address.
    const from = (visitor?: string) => call(key, '/v1/collections/products/search?q=red', { headers: visitor ? { 'X-Forwarded-For': visitor } : {} })
    for (const visitor of ['203.0.113.7', '::ffff:203.0.113.7', '2001:db8::7', '192.0.2.1, 203.0.113.7'])
      expect([visitor, await from(visitor)]).toEqual([visitor, 200])
    for (const visitor of ['192.0.2.1', '2001:db9::1', '203.0.113.7, 192.0.2.1', undefined])
      expect([visitor, await from(visitor)]).toEqual([visitor, 403])
  })

  it('takes the root key on the app\'s port only', async () => {
    const paths = ['/v1/namespaces', '/v1/keys', '//v1/keys', '/v1/%6beys', '/metrics', '/keys']
    const status = async (url: string, path: string) => (await fetch(`${url}${path}`, { headers: { Authorization: `Bearer ${node.adminKey}` } })).status
    for (const path of paths)
      expect([path, await status(node.publicUrl, path)]).toEqual([path, 403])
    expect(await status(node.publicUrl, '/v1/collections')).toBe(401)
    for (const path of ['/v1/namespaces', '/v1/keys', '/metrics'])
      expect([path, await status(node.url, path)]).toEqual([path, 200])
  })

  it('stops a revoked key at once', async () => {
    const { id, key } = await make({ type: 'search' })
    expect(await search(key)).toBe(200)
    expect((await actingAs(alice).post(`${keysUrl()}/${id}/revoke`)).status).toBe(200)
    expect(await search(key)).toBe(401)
  })

  it('rotates to a key that may do something else', async () => {
    const old = await make({ type: 'scoped', actions: ['search'], collections: ['orders'] })
    const res = await actingAs(alice).post(`${keysUrl()}/${old.id}/rotate`, { collections: ['products'], overlap_seconds: 0 })
    expect(res.status).toBe(201)
    const fresh = (await res.json<any>()).data
    expect([await search(old.key, 'orders'), await search(fresh.key, 'orders'), await search(fresh.key)]).toEqual([401, 403, 200])
  })

  it('never passes the end of an overlap on to a new key', async () => {
    const old = await make({ type: 'search' })
    const rotate = (id: string, body: Record<string, unknown>) => actingAs(alice).post(`${keysUrl()}/${id}/rotate`, body)
    const first = await (await rotate(old.id, { overlap_seconds: 3600 })).json<any>()
    expect(first.data.expiresAt).toBeNull()
    expect((await rotate(old.id, { overlap_seconds: 3600 })).status).toBe(409)
    const listed = (await (await actingAs(alice).get(keysUrl())).json<any>()).data
    expect(listed.find((key: any) => key.id === old.id).replaced).toBe(true)

    // A key that ends is renewed by saying until when.
    const until = new Date(Date.now() + 30 * 86_400_000).toISOString()
    expect((await rotate(first.data.id, { expires_at: '2001-01-01' })).status).toBe(422)
    const renewed = await (await rotate(first.data.id, { expires_at: until })).json<any>()
    expect(new Date(renewed.data.expiresAt).getTime()).toBeCloseTo(new Date(until).getTime(), -4)
    const forever = await (await rotate(renewed.data.id, { expires_at: null })).json<any>()
    expect(forever.data.expiresAt).toBeNull()
  })

  it('drops keys that ended without the engine hearing of it, and only those', async () => {
    const kept = await make({ type: 'search' })
    const revoked = await make({ type: 'search' })
    const expired = await make({ type: 'search' })
    const rows = await listApiKeys(projectOwner(Number(project.id)))
    const row = (uuid: string) => rows.find(key => key.uuid === uuid)!.id
    await revokeApiKey(row(revoked.id))
    await updateApiKey(row(expired.id), { expiresAt: new Date(Date.now() - 60_000) })
    // One nobody made here, as a restored backup may hold.
    const { namespace } = await PoolNamespace.where('project_id', Number(project.id)).first() as { namespace: string }
    const made = await fetch(`${node.url}/v1/keys`, { method: 'POST', headers: { Authorization: `Bearer ${node.adminKey}` }, body: JSON.stringify({ namespace, role: 'admin' }) })
    expect(made.status).toBe(201)
    const elsewhere = (await made.json() as { key: string }).key

    expect(await reconcileEngineKeys(0)).toEqual({ dropped: 3, lost: 0, failed: 0 })
    expect([await search(kept.key), await search(revoked.key), await search(expired.key), await search(elsewhere)]).toEqual([200, 401, 401, 401])
    expect(await reconcileEngineKeys(0)).toEqual({ dropped: 0, lost: 0, failed: 0 })
    // The namespace's own key still works.
    expect((await actingAs(alice).get(`/api/projects/${project.uuid}/collections`)).status).toBe(200)
  })

  it('hands out no key when the engine does not answer', async () => {
    const before = (await listApiKeys(projectOwner(Number(project.id)))).filter(key => !key.revokedAt).length
    const { id, key } = await make({ type: 'search' })
    configurePoolRuntime({ url: 'http://127.0.0.1:9', adminKey: node.adminKey })
    try {
      expect((await actingAs(alice).post(keysUrl(), { name: 'Never', type: 'search' })).status).toBe(502)
      expect((await actingAs(alice).post(`${keysUrl()}/${id}/revoke`)).status).toBe(502)
    }
    finally {
      configurePoolRuntime(node)
    }
    expect((await listApiKeys(projectOwner(Number(project.id)))).filter(key => !key.revokedAt)).toHaveLength(before)
    expect(await search(key)).toBe(200)
    // Revoking it again reaches the engine.
    expect((await actingAs(alice).post(`${keysUrl()}/${id}/revoke`)).status).toBe(200)
    expect(await search(key)).toBe(401)
  })

  it('leaves an archived project no key at all', async () => {
    const before = (await listEngineKeys()).length
    // A project of its own: the other tests use the shared one's keys.
    const url = `/api/projects/${(await (await actingAs(alice).post('/api/projects', { name: 'Closing' })).json<any>()).data.uuid}`
    const { key } = (await (await actingAs(alice).post(`${url}/keys`, { name: 'Last', type: 'admin' })).json<any>()).data
    expect((await listEngineKeys()).length).toBeGreaterThan(before)
    // Known to the engine, which has no such collection in this project.
    expect(await search(key)).toBe(404)
    expect((await actingAs(alice).post(`${url}/archive`)).status).toBe(200)
    expect(await search(key)).toBe(401)
    expect(await listEngineKeys()).toHaveLength(before)
  })

  it('finishes archiving a project once the engine is back', async () => {
    const before = (await listEngineKeys()).length
    const uuid = (await (await actingAs(alice).post('/api/projects', { name: 'Closing in a storm' })).json<any>()).data.uuid
    const { key } = (await (await actingAs(alice).post(`/api/projects/${uuid}/keys`, { name: 'Last', type: 'admin' })).json<any>()).data
    configurePoolRuntime({ url: 'http://127.0.0.1:9', adminKey: node.adminKey })
    try {
      expect((await actingAs(alice).post(`/api/projects/${uuid}/archive`)).status).toBe(200)
    }
    finally {
      configurePoolRuntime(node)
    }
    expect(await search(key)).toBe(404)
    expect((await reconcileEngineKeys(0)).failed).toBe(0)
    expect(await search(key)).toBe(401)
    expect((await provisionPendingNamespaces()).suspended).toBe(1)
    expect(await listEngineKeys()).toHaveLength(before)
  })

  it('notices what an engine has lost, and makes what it can again', async () => {
    const made = await make({ type: 'search' })
    clearOpsAlerts()
    // Somebody else's engine, or one restored from an older copy: it knows nothing of ours.
    const empty = await startEngine()
    configurePoolRuntime(empty)
    try {
      const { lost } = await reconcileEngineKeys(0)
      expect(lost).toBeGreaterThan(0)
      await syncPoolUsage()
      expect(listRecentOpsAlerts().map(alert => alert.subject).join()).toContain('lost')
      // The dashboard works again at once; the customer's key cannot be remade.
      expect((await actingAs(alice).get(`/api/projects/${project.uuid}/collections`)).status).toBe(200)
      expect((await fetch(`${empty.url}/v1/collections`, { headers: { Authorization: `Bearer ${made.key}` } })).status).toBe(401)
    }
    finally {
      await empty.stop()
      configurePoolRuntime(node)
    }
    // Back on the first engine, which refuses the key the other one made: that heals too.
    expect((await actingAs(alice).get(`/api/projects/${project.uuid}/collections`)).status).toBe(502)
    await reconcileEngineKeys(0)
    expect((await actingAs(alice).get(`/api/projects/${project.uuid}/collections`)).status).toBe(200)
    expect(await search(made.key)).toBe(200)
  })

  it('bills no search the engine refused', async () => {
    await syncPoolUsage()
    const billed = async () => Number((await db.selectFrom('team_billings').select(['monthly_searches']).where('team_id', '=', Number(project.team_id)).executeTakeFirst() as any)?.monthly_searches ?? 0)
    const before = await billed()
    const run = (collection: string, body: Record<string, unknown>) => actingAs(alice).post(`/api/projects/${project.uuid}/collections/${collection}/search`, body)
    expect((await run('missing', { q: 'x' })).status).toBe(404)
    expect((await run('missing', { q: 'x', api: 'typesense' })).status).toBe(404)
    expect((await run('orders', { q: 'x', filter: 'nowhere = 1' })).status).toBe(422)
    await syncPoolUsage()
    expect(await billed()).toBe(before)
    expect((await run('orders', { q: 'x', limit: null, typos: null })).status).toBe(200)
    await syncPoolUsage()
    expect(await billed()).toBe(before + 1)
  })

  it('reads one document by its id', async () => {
    const at = `/api/projects/${project.uuid}/collections`
    await actingAs(alice).post(at, { name: 'lookup', fields: ['title'] })
    await actingAs(alice).post(`${at}/lookup/documents`, { documents: [{ id: 'a b', title: 'Spaced' }] })
    const found = await actingAs(alice).get(`${at}/lookup/documents/${encodeURIComponent('a b')}`)
    expect(found.status).toBe(200)
    expect((await found.json<any>()).data).toMatchObject({ id: 'a b', title: 'Spaced' })
    expect((await actingAs(alice).get(`${at}/lookup/documents/none`)).status).toBe(404)
  })

  it('goes on with the new root key once the old one was replaced', async () => {
    const path = join(tmpdir(), `searchhq-key-${crypto.randomUUID()}`)
    const pool = config.searchhq.pool as { url: string, adminKey: string, adminKeyFile: string }
    const before = { ...pool }
    writeFileSync(path, 'the-old-one')
    Object.assign(pool, { url: node.url, adminKey: '', adminKeyFile: path })
    configurePoolRuntime(null)
    try {
      expect(await poolHealth()).toBe('refused')
      writeFileSync(path, node.adminKey)
      expect(await poolHealth()).toBe('ok')
    }
    finally {
      Object.assign(pool, { url: before.url, adminKey: before.adminKey, adminKeyFile: before.adminKeyFile })
      configurePoolRuntime(node)
      rmSync(path)
    }
  })

  it('keeps a trace of what somebody did to the search data', async () => {
    const at = `/api/projects/${project.uuid}/collections`
    expect((await actingAs(alice).post(at, { name: 'short-lived', fields: ['title'] })).status).toBe(201)
    expect((await actingAs(alice).put(`${at}/short-lived/synonyms/reds`, { synonyms: ['red', 'crimson'] })).status).toBe(200)
    expect((await actingAs(alice).get(`${at}/short-lived/export`)).status).toBe(200)
    expect((await actingAs(alice).delete(`${at}/short-lived`)).status).toBe(200)
    const rows = await db.selectFrom('activities').where('team_id', '=', Number(project.team_id)).select(['type', 'properties']).orderBy('id', 'desc').limit(4).execute() as Array<{ type: string, properties: string }>
    expect(rows.map(row => row.type)).toEqual(['collection.deleted', 'collection.exported', 'synonym.saved', 'collection.created'])
    expect(rows.every(row => JSON.parse(row.properties).collection === 'short-lived')).toBe(true)
  })

  it('gives a collection made again none of the old one\'s rules', async () => {
    const at = `/api/projects/${project.uuid}/collections`
    const makeAgain = () => actingAs(alice).post(at, { name: 'again', fields: ['title'] })
    await makeAgain()
    await actingAs(alice).put(`${at}/again/synonyms/old`, { synonyms: ['red', 'crimson'] })
    // Dropped through the API, which leaves its set of rules behind.
    const admin = (await make({ type: 'admin' })).key
    expect(await call(admin, '/v1/collections/again', { method: 'DELETE' })).toBe(200)
    await makeAgain()
    expect((await actingAs(alice).put(`${at}/again/synonyms/new`, { synonyms: ['blue', 'azure'] })).status).toBe(200)
    const listed = (await (await actingAs(alice).get(`${at}/again/synonyms`)).json<any>()).data
    expect(listed.map((rule: any) => rule.id)).toEqual(['new'])
  })

  it('keeps both of two first rules saved at once', async () => {
    const at = `/api/projects/${project.uuid}/collections`
    await actingAs(alice).post(at, { name: 'busy', fields: ['title'] })
    const ids = ['a', 'b', 'c', 'd', 'e']
    await Promise.all(ids.map(id => actingAs(alice).put(`${at}/busy/synonyms/${id}`, { synonyms: [`${id}1`, `${id}2`] })))
    const listed = (await (await actingAs(alice).get(`${at}/busy/synonyms`)).json<any>()).data
    expect(listed.map((rule: any) => rule.id).sort()).toEqual(ids)
  })

  it('says when the engine refuses the app itself', async () => {
    expect(await poolHealth()).toBe('ok')
    configurePoolRuntime({ url: node.url, adminKey: 'not-the-root-key' })
    try {
      expect(await poolHealth()).toBe('refused')
    }
    finally {
      configurePoolRuntime(node)
    }
  })
})
