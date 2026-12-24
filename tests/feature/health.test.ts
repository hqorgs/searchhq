import { afterEach, beforeAll, describe, expect, it } from 'bun:test'
import process from 'node:process'
import { actingAs, featureTest } from '@stacksjs/testing'
import { refreshDatabase } from '@stacksjs/testing/database'
import { resetHealthChecks } from '../../app/Actions/HealthAction'
import { configurePoolRuntime, poolMode } from '../../app/Support/zigSearchPool'
import type { Person } from '../fixtures/accounts'
import { owner } from '../fixtures/accounts'

const APP_ENV = process.env.APP_ENV

async function health(): Promise<{ status: number, body: { ok: boolean, status: string, checks: Record<string, string> } }> {
  resetHealthChecks()
  const res = await featureTest().get('/api/health')
  return { status: res.status, body: await res.json() }
}

describe('health and a missing search engine', () => {
  let alice: Person

  beforeAll(async () => {
    await refreshDatabase()
    alice = (await owner('Alice')).user
  }, 60_000)

  afterEach(() => {
    process.env.APP_ENV = APP_ENV
    configurePoolRuntime(null)
    resetHealthChecks()
  })

  it('reports the database and the search engine it checked', async () => {
    const { status, body } = await health()
    expect(status).toBe(200)
    expect(body).toMatchObject({ ok: true, status: 'operational', checks: { database: 'ok', search: 'in_memory' } })
  })

  it('is readable from any origin and lists what the engine speaks', async () => {
    const res = await featureTest().get('/api/health')
    expect(res.headers.get('access-control-allow-origin')).toBe('*')
    const { capabilities } = await res.json<{ capabilities: { protocols: string[], stemming_languages: string[] } }>()
    expect(capabilities.protocols).toContain('native-v1')
    expect(capabilities.stemming_languages).toContain('en')
  })

  it('is degraded, not operational, when the engine does not answer', async () => {
    configurePoolRuntime({ url: 'http://127.0.0.1:9', adminKey: 'zs_unreachable' })
    const { status, body } = await health()
    expect(status).toBe(200)
    expect(body).toMatchObject({ ok: false, status: 'degraded', checks: { database: 'ok', search: 'unreachable' } })
  })

  it('never falls back to the in-memory engine in production', async () => {
    const created = await actingAs(alice).post('/api/projects', { name: 'Before' })
    const { data: project } = await created.json<{ data: { uuid: string } }>()

    process.env.APP_ENV = 'production'
    expect(poolMode()).toBe('unavailable')
    expect((await health()).body).toMatchObject({ ok: false, status: 'degraded', checks: { search: 'not_configured' } })
    const refused = await actingAs(alice).post(`/api/projects/${project.uuid}/collections`, { name: 'docs', fields: ['title'] })
    expect(refused.status).toBe(503)
  })
})
