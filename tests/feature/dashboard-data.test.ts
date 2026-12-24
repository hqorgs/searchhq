import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { db, sqlDateTime } from '@stacksjs/database'
import { pruneRetainedData } from '@stacksjs/orm'
import { actingAs } from '@stacksjs/testing'
import { refreshDatabase } from '@stacksjs/testing/database'
import { changeTeamPlan } from '../../app/Billing/billing'
import { configurePoolRuntime, resetMemoryPool } from '../../app/Support/zigSearchPool'
import { settingsApi } from '../../resources/components/SettingsApi'
import { allowManyProjects, owner } from '../fixtures/accounts'

/** What the dashboard's pages are told by the API: numbers, filters, and changes that change nothing. */
let alice: Awaited<ReturnType<typeof owner>>

const json = async (response: { json: () => Promise<unknown> }) => (await response.json()) as any

afterAll(allowManyProjects())
beforeAll(async () => {
  resetMemoryPool()
  configurePoolRuntime(null)
  await refreshDatabase()
  alice = await owner('DataAlice')
}, 60_000)

describe('analytics of playground searches', () => {
  type Measured = { id: number, uuid: string }

  /** A project whose searches no other test counts. */
  async function measured(name: string): Promise<Measured> {
    const { data } = await json(await actingAs(alice.user).post('/api/projects', { name }))
    const row = await db.selectFrom('projects').select(['id']).where('uuid', '=', data.uuid).executeTakeFirst() as { id: number }
    return { id: Number(row.id), uuid: data.uuid }
  }

  async function logged(project: Measured, rows: Array<{ query: string, hits: number, ms: number, mode?: string, daysAgo?: number }>) {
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

  const analytics = async (project: Measured, query = '') => await actingAs(alice.user).get(`/api/projects/${project.uuid}/analytics${query}`)

  it('answers zeros before the first search', async () => {
    const { data } = await json(await analytics(await measured('Quiet')))
    expect(data.summary).toEqual({ totalSearches: 0, zeroResultCount: 0, zeroResultRate: 0, p50LatencyMs: 0, p95LatencyMs: 0, p99LatencyMs: 0, avgLatencyMs: 0 })
    expect(data.topQueries).toEqual([])
    expect(data.range.days).toBe(30)
    expect(data.traffic.days).toHaveLength(30)
  })

  it('counts every search in the period, however many', async () => {
    const project = await measured('Busy')
    // More than the 5,000 rows it once stopped at.
    for (let batch = 0; batch < 12; batch++)
      await logged(project, Array.from({ length: 500 }, (_, i) => ({ query: 'shoes', hits: 4, ms: i < 250 ? 2 : 10 })))
    await logged(project, [
      { query: '', hits: 9, ms: 1, mode: 'vector' },
      { query: 'nothing', hits: 0, ms: 3 },
      { query: 'nothing', hits: 0, ms: 5 },
      { query: 'old', hits: 1, ms: 1, daysAgo: 40 },
    ])
    const { data } = await json(await analytics(project))
    expect(data.summary).toMatchObject({ totalSearches: 6003, zeroResultCount: 2, zeroResultRate: 0, p50LatencyMs: 3, p95LatencyMs: 10 })
    expect(data.modes).toEqual({ lexical: 6002, vector: 1, hybrid: 0 })
    expect(data.topQueries[0]).toEqual({ query: 'shoes', count: 6000, avgHits: 4, avgLatencyMs: 6 })
    expect(data.topQueries.map((row: any) => row.query)).toEqual(['shoes', 'nothing', '*'])
    expect(data.noResultQueries).toEqual([{ query: 'nothing', collection: 'items', count: 2 }])

    const other = (await json(await analytics(project, '?collection=other'))).data
    expect(other.summary.totalSearches).toBe(0)
    expect(other.traffic).toEqual(data.traffic)
  })

  it('looks back as far as it is asked to, up to 90 days', async () => {
    const project = await measured('Long ago')
    await logged(project, [{ query: 'new', hits: 1, ms: 1 }, { query: 'old', hits: 1, ms: 1, daysAgo: 40 }, { query: 'older', hits: 1, ms: 1, daysAgo: 100 }])
    expect((await json(await analytics(project))).data.summary.totalSearches).toBe(1)
    const { data } = await json(await analytics(project, '?days=90'))
    expect(data.summary.totalSearches).toBe(2)
    expect(data.traffic.days).toHaveLength(90)
    for (const days of ['0', '91', '1.5', 'week'])
      expect((await analytics(project, `?days=${days}`)).status, days).toBe(422)
  })

  it('keeps searches for 90 days and no longer', async () => {
    const project = await measured('Forgetful')
    await logged(project, [{ query: 'recent', hits: 1, ms: 1, daysAgo: 88 }, { query: 'expired', hits: 1, ms: 1, daysAgo: 91 }])
    // What the scheduler runs every night.
    await pruneRetainedData({ actor: 'scheduler' })
    const left = await db.selectFrom('search_query_logs').select(['query']).where('project_id', '=', project.id).execute() as Array<{ query: string }>
    expect(left.map(row => row.query)).toEqual(['recent'])
  })
})

describe('the audit log as CSV', () => {
  it('has every entry the filters match, and no formulas', async () => {
    const { user, teamId } = await owner('Exporter')
    const at = sqlDateTime(new Date())
    const entry = (id: number, extra = {}) => ({ type: 'project.updated', description: `Entry ${id}`, subject_type: 'Project', subject_id: id, team_id: teamId, user_id: user.id, created_at: at, ...extra })
    await db.insertInto('activities').values(Array.from({ length: 1001 }, (_, index) => entry(index + 1))).execute()
    await db.insertInto('activities').values([entry(2000, { type: 'api_key.created', description: '=HYPERLINK("https://evil.example")', properties: '{"name":"a,b"}' })]).execute()

    const all = await actingAs(user).get('/api/audit-log/export')
    expect(all.status).toBe(200)
    expect(all.headers.get('content-disposition')).toMatch(/^attachment; filename="searchhq-audit-log-\d{4}-\d\d-\d\d\.csv"$/)
    const lines = (await all.text()).trimEnd().split('\r\n')
    expect(lines[0]).toStartWith('id,time,action,description,actor_id,actor,')
    expect(lines).toHaveLength(1003)

    const keys = (await (await actingAs(user).get('/api/audit-log/export?action=api_key.*')).text()).trimEnd().split('\r\n')
    expect(keys).toHaveLength(2)
    expect(keys[1]).toContain(`"'=HYPERLINK(""https://evil.example"")"`)
    expect(keys[1]).toContain('Exporter')
    expect(keys[1]).toContain('"{""name"":""a,b""}"')
    expect((await actingAs(user).get('/api/audit-log/export?from=yesterday')).status).toBe(422)

    // Each download is itself in the log, with what it was narrowed to; the refused one is not.
    const { data } = await (await actingAs(user).get('/api/audit-log?action=team.audit_log_exported')).json<{ data: Array<{ properties: unknown }> }>()
    expect(data.map(entry => entry.properties ?? {})).toEqual([{ action: 'api_key.*' }, {}])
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
