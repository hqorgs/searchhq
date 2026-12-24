import { beforeAll, describe, expect, it } from 'bun:test'
import { db, sqlDateTime } from '@stacksjs/database'
import { actingAs } from '@stacksjs/testing'
import { refreshDatabase } from '@stacksjs/testing/database'
import { changeTeamPlan } from '../../app/Billing/billing'
import { configurePoolRuntime, resetMemoryPool } from '../../app/Support/zigSearchPool'
import { settingsApi } from '../../resources/components/SettingsApi'
import { owner } from '../fixtures/accounts'

/** What the dashboard's pages are told by the API: numbers, filters, and changes that change nothing. */
let alice: Awaited<ReturnType<typeof owner>>

const json = async (response: Response) => (await response.json()) as any

beforeAll(async () => {
  resetMemoryPool()
  configurePoolRuntime(null)
  await refreshDatabase()
  alice = await owner('DataAlice')
}, 60_000)

describe('analytics of playground searches', () => {
  let project: { id: number, uuid: string }

  async function logged(rows: Array<{ query: string, hits: number, ms: number, mode?: string, daysAgo?: number }>) {
    await db.insertInto('search_query_logs').values(rows.map(row => ({
      project_id: project.id,
      team_id: alice.teamId,
      collection: 'items',
      query: row.query,
      mode: row.mode ?? 'lexical',
      hit_count: row.hits,
      latency_ms: row.ms,
      status_code: 200,
      created_at: sqlDateTime(new Date(Date.now() - (row.daysAgo ?? 0) * 86_400_000)),
    }))).execute()
  }

  const analytics = async (query = '') => await actingAs(alice.user).get(`/api/projects/${project.uuid}/analytics${query}`)

  beforeAll(async () => {
    const { data } = await json(await actingAs(alice.user).post('/api/projects', { name: 'Measured' }))
    const row = await db.selectFrom('projects').select(['id']).where('uuid', '=', data.uuid).executeTakeFirst() as { id: number }
    project = { id: Number(row.id), uuid: data.uuid }
  })

  it('answers zeros before the first search', async () => {
    const { data } = await json(await analytics())
    expect(data.summary).toEqual({ totalSearches: 0, zeroResultCount: 0, zeroResultRate: 0, p50LatencyMs: 0, p95LatencyMs: 0, p99LatencyMs: 0, avgLatencyMs: 0 })
    expect(data.topQueries).toEqual([])
    expect(data.range.days).toBe(30)
    expect(data.traffic.days).toHaveLength(30)
  })

  it('counts every search in the period, however many', async () => {
    // More than the 5,000 rows it once stopped at.
    for (let batch = 0; batch < 12; batch++)
      await logged(Array.from({ length: 500 }, (_, i) => ({ query: 'shoes', hits: 4, ms: i < 250 ? 2 : 10 })))
    await logged([
      { query: '', hits: 9, ms: 1, mode: 'vector' },
      { query: 'nothing', hits: 0, ms: 3 },
      { query: 'nothing', hits: 0, ms: 5 },
      { query: 'old', hits: 1, ms: 1, daysAgo: 40 },
    ])
    const { data } = await json(await analytics())
    expect(data.summary).toMatchObject({ totalSearches: 6003, zeroResultCount: 2, zeroResultRate: 0, p50LatencyMs: 3, p95LatencyMs: 10 })
    expect(data.modes).toEqual({ lexical: 6002, vector: 1, hybrid: 0 })
    expect(data.topQueries[0]).toEqual({ query: 'shoes', count: 6000, avgHits: 4, avgLatencyMs: 6 })
    expect(data.topQueries.map((row: any) => row.query)).toEqual(['shoes', 'nothing', '*'])
    expect(data.noResultQueries).toEqual([{ query: 'nothing', count: 2 }])
  })

  it('looks back as far as it is asked to, up to 90 days', async () => {
    const { data } = await json(await analytics('?days=90'))
    expect(data.summary.totalSearches).toBe(6004)
    expect(data.traffic.days).toHaveLength(90)
    for (const days of ['0', '91', '1.5', 'week'])
      expect((await analytics(`?days=${days}`)).status, days).toBe(422)
  })
})

describe('the audit log\'s System filter', () => {
  it('finds everything the page labels System', async () => {
    const at = sqlDateTime(new Date())
    await db.insertInto('activities').values([
      { type: 'project.created', description: 'Made at sign-up', team_id: alice.teamId, user_id: null, causer: null, created_at: at },
      { type: 'project.created', description: 'Made by a job', team_id: alice.teamId, user_id: null, causer: 'system', created_at: at },
    ] as never).execute()
    const { data } = await json(await actingAs(alice.user).get('/api/audit-log?actor=system&limit=100'))
    expect(data.map((entry: any) => entry.description)).toEqual(expect.arrayContaining(['Made at sign-up', 'Made by a job']))
    expect(data.every((entry: any) => entry.actor.user_id === null)).toBe(true)
  })
})

describe('resizing a cluster to the size it has', () => {
  it('changes nothing and leaves no audit entry', async () => {
    await changeTeamPlan(alice.teamId, 'starter')
    const { data: cluster } = await json(await actingAs(alice.user).post('/api/clusters', { name: 'Same', size: 's-2vcpu-4gb', region: 'nbg1' }))
    const resized = async () => (await json(await actingAs(alice.user).get('/api/audit-log?action=cluster.resized'))).data.length
    const same = await actingAs(alice.user).post(`/api/clusters/${cluster.id}/resize`, { size: 's-2vcpu-4gb' })
    expect(same.status).toBe(200)
    expect((await json(same)).data.plan.action).toBe(cluster.plan.action)
    expect(await resized()).toBe(0)
    expect((await actingAs(alice.user).post(`/api/clusters/${cluster.id}/resize`, { size: 'm-4vcpu-8gb' })).status).toBe(200)
    expect(await resized()).toBe(1)
  })
})

describe('the ownership requests Settings sends', () => {
  it('reach the routes that decide them', async () => {
    const transfer = settingsApi.transferOwnership(alice.teamId, Number(alice.user.id) + 1000, 'not-the-password')
    // Refused for the password, before anything about the member is looked at.
    expect((await actingAs(alice.user).post(transfer.path, transfer.body)).status).toBe(403)
    // An owner cannot leave a team without one.
    const leave = settingsApi.leaveTeam(alice.teamId)
    expect((await actingAs(alice.user).post(leave.path, leave.body)).status).toBe(409)
  })
})
