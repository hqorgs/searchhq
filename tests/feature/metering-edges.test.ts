import { afterEach, beforeAll, beforeEach, describe, expect, it, setSystemTime } from 'bun:test'
import { config } from '@stacksjs/config'
import { resetRateLimiters } from '@stacksjs/router'
import { actingAs } from '@stacksjs/testing'
import { refreshDatabase } from '@stacksjs/testing/database'
import { changeTeamPlan, ensureTeamBilling, getTierSpec, recordSearchUsage, recordServedSearches, updateTeamSpendCap } from '../../app/Billing/billing'
import { billingRecipients } from '../../app/Billing/notices'
import { run } from '../../app/Billing/sql'
import { syncPoolUsage } from '../../app/Billing/usage-sync'
import { requireRoomForCluster } from '../../app/Actions/Cluster/CreateClusterAction'
import Cluster from '../../app/Models/Cluster'
import PoolNamespace from '../../app/Models/PoolNamespace'
import Project from '../../app/Models/Project'
import { clearOpsAlerts, listRecentOpsAlerts } from '../../app/Support/opsAlerts'
import { configurePoolRuntime } from '../../app/Support/zigSearchPool'
import { owner } from '../fixtures/accounts'

const MINUTE = 60_000

describe('metering at the edges', () => {
  const engine = { started: 0, searches: 0, down: false, afterCounting: () => {} }
  let server: ReturnType<typeof Bun.serve>
  let team: Awaited<ReturnType<typeof owner>>

  const searches = async () => Number((await ensureTeamBilling(team.teamId)).monthlySearches)

  beforeAll(async () => {
    await refreshDatabase()
  })

  beforeEach(async () => {
    resetRateLimiters()
    clearOpsAlerts()
    setSystemTime(new Date('2026-11-15T12:00:00Z'))
    Object.assign(engine, { started: Date.parse('2026-11-01T00:00:00Z'), searches: 0, down: false, afterCounting: () => {} })
    run('DELETE FROM pool_namespaces')
    team = await owner('Edges')
    const project = await Project.create({ team_id: team.teamId, name: 'Shop', slug: 'shop' } as never)
    const quota = getTierSpec('free')
    await PoolNamespace.create({ project_id: Number(project.id), team_id: team.teamId, namespace: `edge-${project.id}`, planTier: 'free', maxCollections: quota.maxCollections, maxDocuments: quota.maxDocuments, searchesPerSecond: quota.searchesPerSecond, status: 'provisioned' })
    server = Bun.serve({
      port: 0,
      fetch(request) {
        if (engine.down)
          return new Response('', { status: 503 })
        if (new URL(request.url).pathname === '/metrics')
          return new Response(`# TYPE zig_search_uptime_seconds gauge\nzig_search_uptime_seconds ${Math.floor((Date.now() - engine.started) / 1000)}\n`)
        const counted = Response.json({ namespaces: [{ name: `edge-${project.id}`, documents: 1, usage: { searches: engine.searches } }] })
        engine.afterCounting()
        return counted
      },
    })
    configurePoolRuntime({ url: `http://127.0.0.1:${server.port}`, adminKey: 'root' })
  })

  afterEach(() => {
    configurePoolRuntime(null)
    server.stop(true)
    setSystemTime()
  })

  it('bills nothing twice when the engine restarts between its counters and its start', async () => {
    engine.searches = 1000
    await syncPoolUsage()
    setSystemTime(new Date('2026-11-15T12:05:00Z'))
    engine.afterCounting = () => {
      engine.started = Date.parse('2026-11-15T12:04:30Z')
      engine.searches = 3
      engine.afterCounting = () => {}
    }
    await syncPoolUsage()
    expect(await searches()).toBe(1003)
  })

  it('bills everything an engine counted since it restarted, even past the old count', async () => {
    engine.searches = 1000
    await syncPoolUsage()
    expect(await searches()).toBe(1000)

    setSystemTime(new Date('2026-11-15T12:05:00Z'))
    engine.started = Date.parse('2026-11-15T12:02:00Z')
    engine.searches = 1500
    await syncPoolUsage()
    expect(await searches()).toBe(2500)
    // The same start is not a restart twice.
    engine.searches = 1501
    await syncPoolUsage()
    expect(await searches()).toBe(2501)
  })

  it('starts over with an engine that has counted nothing yet', async () => {
    engine.searches = 1000
    await syncPoolUsage()
    setSystemTime(new Date('2026-11-15T12:05:00Z'))
    Object.assign(engine, { started: Date.parse('2026-11-15T12:04:00Z'), searches: 0 })
    await syncPoolUsage()
    setSystemTime(new Date('2026-11-15T12:10:00Z'))
    engine.searches = 1200
    await syncPoolUsage()
    expect(await searches()).toBe(2200)
  })

  it('puts a month\'s last searches in that month', async () => {
    setSystemTime(new Date('2026-11-30T23:58:00Z'))
    engine.searches = 10
    await syncPoolUsage()
    engine.searches = 15
    setSystemTime(new Date('2026-12-01T00:02:00Z'))
    // Somebody opens Billing before the next sync.
    expect(await searches()).toBe(10)
    await syncPoolUsage()
    expect(await searches()).toBe(0)
    expect(run('SELECT searches FROM billing_periods WHERE team_id = ?', [team.teamId]).map(row => Number(row.searches))).toEqual([15])
  })

  it('closes the month without them once the engine has been silent for an hour', async () => {
    setSystemTime(new Date('2026-11-30T23:58:00Z'))
    engine.searches = 10
    await syncPoolUsage()
    engine.down = true
    setSystemTime(new Date(Date.parse('2026-12-01T00:00:00Z') + 59 * MINUTE))
    expect(await searches()).toBe(10)
    setSystemTime(new Date(Date.parse('2026-12-01T00:00:00Z') + 61 * MINUTE))
    expect(await searches()).toBe(0)
  })

  it('lets a team search in the new month while the old one waits for its last sync', async () => {
    await recordServedSearches(team.teamId, getTierSpec('free').includedSearches)
    expect((await recordSearchUsage(team.teamId)).allowed).toBe(false)
    run('UPDATE pool_namespaces SET metered_at = ?', ['2026-11-30T23:55:00.000Z'])
    setSystemTime(new Date('2026-12-01T00:02:00Z'))
    expect((await recordSearchUsage(team.teamId)).allowed).toBe(true)
  })

  it('bills a month that ended on the plan it was made on, whenever the team changes it', async () => {
    await ensureTeamBilling(team.teamId)
    run('UPDATE pool_namespaces SET metered_at = ?', ['2026-11-30T23:55:00.000Z'])
    setSystemTime(new Date('2026-12-01T00:02:00Z'))
    run('DELETE FROM pool_namespaces')
    run('UPDATE projects SET archived_at = ? WHERE team_id = ?', ['2026-11-20 00:00:00', team.teamId])
    await changeTeamPlan(team.teamId, 'starter')
    const [november] = run('SELECT plan_tier, total_cents FROM billing_periods WHERE team_id = ?', [team.teamId])
    expect(november).toMatchObject({ plan_tier: 'free', total_cents: 0 })
  })

  it('bills what a project served before it was archived', async () => {
    engine.searches = 7
    run('UPDATE pool_namespaces SET status = ?', ['suspended'])
    await syncPoolUsage()
    expect(await searches()).toBe(7)
  })

  it('changes neither cap nor address when the field is missing or misspelled', async () => {
    const patch = async (path: string, body: unknown) => (await actingAs(team.user).patch(`/api/billing/${path}`, body as never)).status
    await updateTeamSpendCap(team.teamId, 5000)
    for (const body of [{}, { spendCapCents: 9000 }, { spend_cap_cents: true }, { spend_cap_cents: [] }, { spend_cap_cents: ' ' }, { spend_cap_cents: 1e15 }])
      expect([body, await patch('spend-cap', body)]).toEqual([body, 422])
    expect(await patch('email', { email: 'pay@example.test' })).toBe(200)
    expect(await patch('email', { billingEmail: 'new@example.test' })).toBe(422)
    const row = await ensureTeamBilling(team.teamId)
    expect([Number(row.spendCapCents), String(row.billingEmail)]).toEqual([5000, 'pay@example.test'])
  })

  it('tells ops once about a Free team far past its limit', async () => {
    const { includedSearches } = getTierSpec('free')
    const alerts = () => listRecentOpsAlerts().filter(alert => alert.subject.includes('far past')).length
    await recordServedSearches(team.teamId, includedSearches * 2)
    expect(alerts()).toBe(0)
    await recordServedSearches(team.teamId, includedSearches)
    await recordServedSearches(team.teamId, 1)
    expect(alerts()).toBe(1)
  })

  it('lets a cap left over from a paid plan be raised and removed, and no new one be set', async () => {
    const cap = (cents: number | null) => actingAs(team.user).patch('/api/billing/spend-cap', { spend_cap_cents: cents })
    expect((await cap(5000)).status).toBe(402)
    await updateTeamSpendCap(team.teamId, 5000)
    expect((await cap(4000)).status).toBe(402)
    expect((await cap(6000)).status).toBe(200)
    expect((await cap(null)).status).toBe(200)
  })

  it('sends notices to the billing address once there is one', async () => {
    const save = (email: string) => actingAs(team.user).patch('/api/billing/email', { email })
    expect((await save('not an address')).status).toBe(422)
    expect((await save('accounts@example.test')).status).toBe(200)
    const billing = await ensureTeamBilling(team.teamId)
    expect(await billingRecipients(team.teamId, billing.billingEmail as string)).toEqual(['accounts@example.test'])
    expect((await save('')).status).toBe(200)
    expect((await ensureTeamBilling(team.teamId)).billingEmail ?? null).toBeNull()
  })

  it('takes back a cluster made at the same time as the last one allowed', async () => {
    configurePoolRuntime(null)
    await changeTeamPlan(team.teamId, 'starter')
    const clusters = config.searchhq.clusters as { maxPerTeam: number }
    const { maxPerTeam } = clusters
    clusters.maxPerTeam = 1
    try {
      const made: number[] = []
      for (const name of ['one', 'two'])
        made.push(Number((await Cluster.create({ team_id: team.teamId, name, slug: name, region: 'fsn1', size: 's-2vcpu-4gb', replicas: 0, vcpus: 2, memoryMb: 4096, storageGb: 80, hourlyCents: 1, hostname: `${name}.example.test`, version: '0.1.1', status: 'provisioning', planJson: '{}' })).id))
      await requireRoomForCluster(team.teamId, made[0])
      expect(requireRoomForCluster(team.teamId, made[1])).rejects.toThrow('1 dedicated')
      await Bun.sleep(0)
      expect(run('SELECT id FROM clusters WHERE team_id = ?', [team.teamId]).map(row => Number(row.id))).toEqual([made[0]!])
    }
    finally {
      clusters.maxPerTeam = maxPerTeam
    }
  })
})
