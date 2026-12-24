import { beforeAll, beforeEach, describe, expect, it } from 'bun:test'
import { config } from '@stacksjs/config'
import { db } from '@stacksjs/database'
import { resetRateLimiters } from '@stacksjs/router'
import { actingAs } from '@stacksjs/testing'
import { refreshDatabase } from '@stacksjs/testing/database'
import { ensureTeamBilling } from '../../app/Billing/billing'
import Cluster from '../../app/Models/Cluster'
import Project from '../../app/Models/Project'
import { requireRoomForKey } from '../../app/Support/apiKeys'
import { changeCluster } from '../../app/Support/clusters'
import { withUniqueSlug } from '../../app/Support/projects'
import { resetMemoryPool } from '../../app/Support/zigSearchPool'
import type { ClusterRow } from '../../app/Support/rows'
import type { Person } from '../fixtures/accounts'
import { owner } from '../fixtures/accounts'

const made = async (who: Person, path: string, body: Record<string, unknown>) => (await (await actingAs(who).post(path, body)).json<{ data: any }>()).data

async function plannedCluster(name: string): Promise<{ user: Person, teamId: number, cluster: any }> {
  const { user, teamId } = await owner(name)
  await ensureTeamBilling(teamId)
  await db.updateTable('team_billings').set({ plan_tier: 'scale' } as never).where('team_id', '=', teamId).execute()
  return { user, teamId, cluster: await made(user, '/api/clusters', { name: 'Prod', provider: 'aws', region: 'us-east-1', size: 's-2vcpu-4gb', replicas: 0 }) }
}

describe('two changes at once', () => {
  beforeAll(() => refreshDatabase(), 60_000)
  beforeEach(() => {
    resetRateLimiters()
    resetMemoryPool()
  })

  it('saves the first change to a cluster and refuses one planned from the old state', async () => {
    const { user, teamId, cluster } = await plannedCluster('Racing')
    const stale = (await Cluster.where('team_id', teamId).first())! as ClusterRow
    expect((await actingAs(user).delete(`/api/clusters/${cluster.id}`)).status).toBe(200)

    await expect(changeCluster(stale, { replicas: 2, planJson: '{}' })).rejects.toMatchObject({ status: 409 })
    expect((await Cluster.where('team_id', teamId).first())!).toMatchObject({ status: 'deleted', replicas: 0 })
  })

  it('picks another slug when somebody else took the one it found free', async () => {
    const { teamId } = await owner('Slugs')
    const save = (slug: string) => Project.create({ name: 'Shop', slug, team_id: teamId })
    await save('shop')
    // Both saw "shop" free; this one is second.
    const free = ['shop', 'shop-2']
    expect((await withUniqueSlug(async () => free.shift()!, save)).slug).toBe('shop-2')
  })

  it('files a cluster change once in the audit log', async () => {
    const { user, teamId, cluster } = await plannedCluster('Logged')
    expect((await actingAs(user).post(`/api/clusters/${cluster.id}/resize`, { replicas: 1 })).status).toBe(200)
    const types = (await db.selectFrom('activities').select(['type']).where('team_id', '=', teamId).execute() as Array<{ type: string }>).map(row => row.type).filter(type => type.startsWith('cluster.'))
    expect(types).toEqual(['cluster.created', 'cluster.resized'])
  })

  it('never leaves a project with more keys than it may have', async () => {
    const { user } = await owner('Keys')
    const project = await made(user, '/api/projects', { name: 'Shop' })
    const max = config.searchhq.keys.maxPerProject
    config.searchhq.keys.maxPerProject = 2 as typeof max
    try {
      const statuses = await Promise.all([1, 2, 3, 4].map(async n => (await actingAs(user).post(`/api/projects/${project.uuid}/keys`, { name: `Key ${n}`, type: 'admin' })).status))
      expect(statuses.filter(status => status === 201).length).toBeLessThanOrEqual(2)
      const [row] = (await (await actingAs(user).get('/api/projects')).json<{ data: any[] }>()).data
      expect(row.keys).toEqual({ admin: 2, search: 0, scoped: 0 })
      // The check made after a key exists counts the ones made before it.
      const ids = (await db.selectFrom('api_keys').select(['id']).where('owner_id', '=', String(row.id)).where('revoked_at', 'is', null).orderBy('id').execute() as Array<{ id: number }>).map(key => Number(key.id))
      await requireRoomForKey(Number(row.id), ids[1])
      await expect(requireRoomForKey(Number(row.id), ids[1]! + 1_000).then(() => requireRoomForKey(Number(row.id)))).rejects.toMatchObject({ status: 409 })
    }
    finally {
      config.searchhq.keys.maxPerProject = max
    }
  })

  it('leaves the keys of an archived project alone', async () => {
    const { user } = await owner('Archived')
    const project = await made(user, '/api/projects', { name: 'Old' })
    const key = await made(user, `/api/projects/${project.uuid}/keys`, { name: 'Server', type: 'admin' })
    await actingAs(user).post(`/api/projects/${project.uuid}/archive`)
    expect((await actingAs(user).patch(`/api/projects/${project.uuid}/keys/${key.id}`, { name: 'New name' })).status).toBe(409)
  })
})

describe('what a request may hold', () => {
  beforeAll(() => refreshDatabase(), 60_000)
  beforeEach(() => {
    resetRateLimiters()
    resetMemoryPool()
  })

  it('refuses rules, vectors and id fields the engine cannot use', async () => {
    const { user } = await owner('Checked')
    const project = await made(user, '/api/projects', { name: 'Shop' })
    const base = `/api/projects/${project.uuid}/collections`
    expect((await actingAs(user).post(base, { name: 'bad', fields: ['title'], id: 'a b/c' })).status).toBe(422)
    expect((await actingAs(user).post(base, { name: 'shoes', fields: ['title'] })).status).toBe(201)

    const put = async (path: string, body: Record<string, unknown>) => (await actingAs(user).put(`${base}/shoes/${path}`, body)).status
    expect(await put('synonyms/many', { synonyms: Array.from({ length: 101 }, (_, n) => `w${n}`) })).toBe(422)
    expect(await put('synonyms/long', { synonyms: ['boot', 'x'.repeat(201)] })).toBe(422)
    expect(await put('curations/shape', { query: 'boot', includes: [{ position: 1 }] })).toBe(422)
    expect(await put('curations/place', { query: 'boot', includes: [{ id: '1', position: 0 }] })).toBe(422)
    expect(await put('curations/fine', { query: 'boot', includes: [{ id: '1', position: 1 }], excludes: [{ id: '2' }] })).toBe(200)

    const search = async (body: Record<string, unknown>) => (await actingAs(user).post(`${base}/shoes/search`, body)).status
    expect(await search({ vector: { field: 'embedding', values: ['a'] } })).toBe(422)
    expect(await search({ hybrid: { values: [0.1] } })).toBe(422)
  })
})
