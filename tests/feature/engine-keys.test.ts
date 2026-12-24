import type { EngineNode } from '../fixtures/engine'
import type { Person } from '../fixtures/accounts'
import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { listApiKeys, revokeApiKey, updateApiKey } from '@stacksjs/auth'
import { actingAs } from '@stacksjs/testing'
import { refreshDatabase } from '@stacksjs/testing/database'
import Project from '../../app/Models/Project'
import { projectOwner } from '../../app/Support/apiKeys'
import { reconcileEngineKeys } from '../../app/Support/projectKeys'
import { configurePoolRuntime, listEngineKeys, provisionProjectNamespace, resetMemoryPool } from '../../app/Support/zigSearchPool'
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
    const res = await fetch(`${node.url}${path}`, { ...init, headers: { 'Authorization': `Bearer ${key}`, 'Content-Type': 'application/json' } })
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
    node = await startEngine()
    configurePoolRuntime(node)
    const a = await owner('Alice')
    alice = a.user
    const created = await (await actingAs(alice).post('/api/projects', { name: 'Shop' })).json<any>()
    project = await Project.where('uuid', created.data.uuid).first()
    await provisionProjectNamespace(project, 'growth')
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

    const usage = (await make({ type: 'scoped', actions: ['usage:read'] })).key
    expect(await search(usage)).toBe(401)
  })

  it('limits a key to its collections, by name or prefix', async () => {
    const named = (await make({ type: 'search', collections: ['products'] })).key
    expect([await search(named), await search(named, 'orders')]).toEqual([200, 403])
    const prefix = (await make({ type: 'search', collections: ['ord*'] })).key
    expect([await search(prefix), await search(prefix, 'orders')]).toEqual([403, 200])
  })

  it('accepts the headers the docs name, on all three APIs', async () => {
    const { key } = await make({ type: 'search' })
    const status = async (path: string, headers: Record<string, string>, body?: string) => (await fetch(`${node.url}${path}`, { method: body ? 'POST' : 'GET', headers, body })).status
    expect(await status('/v1/collections/products/search', { 'X-API-Key': key }, '{"q":"red"}')).toBe(200)
    expect(await status('/collections/products/documents/search?q=red&query_by=title', { 'X-TYPESENSE-API-KEY': key })).toBe(200)
    expect(await status('/indexes/products/search', { 'Authorization': `Bearer ${key}`, 'Content-Type': 'application/json' }, '{"q":"red"}')).toBe(200)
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

  it('drops keys that ended without the engine hearing of it, and only those', async () => {
    const kept = await make({ type: 'search' })
    const revoked = await make({ type: 'search' })
    const expired = await make({ type: 'search' })
    const admin = await make({ type: 'admin' })
    const rows = await listApiKeys(projectOwner(Number(project.id)))
    const row = (uuid: string) => rows.find(key => key.uuid === uuid)!.id
    await revokeApiKey(row(revoked.id))
    await updateApiKey(row(expired.id), { expiresAt: new Date(Date.now() - 60_000) })
    const minted = await fetch(`${node.url}/keys`, { method: 'POST', headers: { Authorization: `Bearer ${admin.key}` }, body: '{"value":"made-elsewhere","actions":["*"],"collections":["*"]}' })
    expect(minted.status).toBe(201)

    expect(await reconcileEngineKeys(0)).toEqual({ dropped: 3, failed: 0 })
    expect([await search(kept.key), await search(revoked.key), await search(expired.key), await search('made-elsewhere')]).toEqual([200, 401, 401, 401])
    expect(await reconcileEngineKeys(0)).toEqual({ dropped: 0, failed: 0 })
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
})
