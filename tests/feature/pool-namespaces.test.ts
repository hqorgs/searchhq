import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'bun:test'
import process from 'node:process'
import { actingAs } from '@stacksjs/testing'
import { refreshDatabase } from '@stacksjs/testing/database'
import PoolNamespace from '../../app/Models/PoolNamespace'
import Project from '../../app/Models/Project'
import { configurePoolRuntime, provisionPendingNamespaces, provisionProjectNamespace, resetMemoryPool } from '../../app/Support/zigSearchPool'
import type { Person } from '../fixtures/accounts'
import { allowManyProjects, owner } from '../fixtures/accounts'

const APP_ENV = process.env.APP_ENV

/** An engine that only knows namespaces and keys, and counts what it is asked. */
function fakeEngine() {
  const keys = new Map<string, string>()
  /** The rate each key was made with, in order. */
  const rates: number[] = []
  const state = { refusesKeys: false }
  let minted = 0
  const server = Bun.serve({
    port: 0,
    async fetch(req) {
      const { pathname } = new URL(req.url)
      if (req.method === 'POST' && pathname === '/v1/keys') {
        if (state.refusesKeys)
          return Response.json({ error: 'busy' }, { status: 503 })
        const id = `key${++minted}`
        const asked = await req.json() as { namespace: string, searches_per_second: number }
        keys.set(id, asked.namespace)
        rates.push(asked.searches_per_second)
        // Long enough for a second request to be minting as well.
        await Bun.sleep(20)
        return Response.json({ id, key: `zs_${id}` }, { status: 201 })
      }
      if (req.method === 'DELETE' && pathname.startsWith('/v1/keys/'))
        return Response.json({ dropped: keys.delete(pathname.slice('/v1/keys/'.length)) })
      return Response.json({ name: pathname.split('/').at(-1) })
    },
  })
  return { keys, rates, state, url: `http://127.0.0.1:${server.port}`, stop: () => server.stop(true) }
}

describe('project namespaces', () => {
  let alice: Person

  afterAll(allowManyProjects())
  beforeAll(async () => {
    await refreshDatabase()
    alice = (await owner('Alice')).user
  }, 60_000)

  beforeEach(resetMemoryPool)
  afterEach(() => {
    process.env.APP_ENV = APP_ENV
    configurePoolRuntime(null)
  })

  const create = (name: string) => actingAs(alice).post('/api/projects', { name })
  const row = async (uuid: string) => (await PoolNamespace.where('project_id', Number((await Project.where('uuid', uuid).first())!.id)).first())!

  it('gives a reused project name its own namespace', async () => {
    const first = await (await create('Shop')).json<any>()
    expect((await actingAs(alice).patch(`/api/projects/${first.data.uuid}`, { name: 'Old shop' })).status).toBe(200)
    const second = await create('Shop')
    expect(second.status).toBe(201)
    expect((await second.json<any>()).pool.namespace).not.toBe(first.pool.namespace)
  })

  it('creates the project when the engine is down, and finishes its namespace later', async () => {
    configurePoolRuntime({ url: 'http://127.0.0.1:9', adminKey: 'zs_root' })
    const created = await create('Made while down')
    expect(created.status).toBe(201)
    const { data, pool } = await created.json<any>()
    expect(pool.status).toBe('pending')

    const engine = fakeEngine()
    try {
      configurePoolRuntime({ url: engine.url, adminKey: 'zs_root' })
      expect((await provisionPendingNamespaces()).failed).toBe(0)
      const finished = await row(data.uuid)
      expect(finished.status).toBe('provisioned')
      expect(engine.keys.has(String(finished.engineKeyId))).toBe(true)
    }
    finally {
      engine.stop()
    }
  })

  it('creates the project in production before an engine is set up', async () => {
    process.env.APP_ENV = 'production'
    const created = await create('Before launch')
    expect(created.status).toBe(201)
    const { data, pool } = await created.json<any>()
    expect(pool.status).toBe('pending')
    const shown = await actingAs(alice).get(`/api/projects/${data.uuid}/pool`)
    expect(shown.status).toBe(200)
    expect((await shown.json<any>()).data).toMatchObject({ mode: 'unavailable', status: 'pending', usage: null })
  })

  it('keeps one engine key when requests provision at once, and replaces an in-memory one', async () => {
    const { data } = await (await create('Busy')).json<any>()
    expect(String((await row(data.uuid)).engineKeyId)).toStartWith('mem_')
    const project = (await Project.where('uuid', data.uuid).first())!
    const engine = fakeEngine()
    try {
      configurePoolRuntime({ url: engine.url, adminKey: 'zs_root' })
      const rows = await Promise.all([1, 2, 3].map(() => provisionProjectNamespace(project)))
      const kept = await row(data.uuid)
      expect([...engine.keys.keys()]).toEqual([String(kept.engineKeyId)])
      expect(rows.map(r => r.engineAdminKey)).toEqual(Array.from({ length: 3 }, () => `zs_${String(kept.engineKeyId)}`))
    }
    finally {
      engine.stop()
    }
  })

  it('makes a faster key when the plan gets faster, and only then', async () => {
    const { data } = await (await create('Growing')).json<any>()
    const project = (await Project.where('uuid', data.uuid).first())!
    const engine = fakeEngine()
    try {
      configurePoolRuntime({ url: engine.url, adminKey: 'zs_root' })
      for (const plan of ['free', 'free', 'starter', 'scale', 'free'] as const)
        await provisionProjectNamespace(project, plan)
      expect(engine.rates).toEqual([10, 100, 2000])
      expect((await row(data.uuid)).engineAdminKey).toBe('zs_key3')
    }
    finally {
      engine.stop()
    }
  })

  it('makes that key later when the engine could not', async () => {
    const { data } = await (await create('Unlucky')).json<any>()
    const project = (await Project.where('uuid', data.uuid).first())!
    const engine = fakeEngine()
    try {
      configurePoolRuntime({ url: engine.url, adminKey: 'zs_root' })
      await provisionProjectNamespace(project, 'free')
      engine.state.refusesKeys = true
      await expect(provisionProjectNamespace(project, 'starter')).rejects.toThrow()
      engine.state.refusesKeys = false
      await provisionProjectNamespace(project, 'starter')
      expect(engine.rates).toEqual([10, 100])
      expect((await row(data.uuid)).engineAdminKey).toBe('zs_key2')
    }
    finally {
      engine.stop()
    }
  })
})
