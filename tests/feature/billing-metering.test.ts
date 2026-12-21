import { afterEach, beforeAll, describe, expect, it } from 'bun:test'
import { config } from '@stacksjs/config'
import { actingAs } from '@stacksjs/testing'
import { refreshDatabase } from '@stacksjs/testing/database'
import { calculateInvoicePreview, changeTeamPlan, closeClusterSegment, ensureTeamBilling, getTierSpec, openClusterSegment, recordSearchUsage, repriceClusterSegment, updateTeamSpendCap } from '../../app/Billing/billing'
import { syncPoolUsage } from '../../app/Billing/usage-sync'
import BillingPeriod from '../../app/Models/BillingPeriod'
import Cluster from '../../app/Models/Cluster'
import PoolNamespace from '../../app/Models/PoolNamespace'
import Project from '../../app/Models/Project'
import TeamBilling from '../../app/Models/TeamBilling'
import { markClusterRunning } from '../../app/Support/clusters'
import { clearOpsAlerts, listRecentOpsAlerts } from '../../app/Support/opsAlerts'
import { configurePoolRuntime, createCollection, resetMemoryPool, searchCollection, upsertDocuments } from '../../app/Support/zigSearchPool'
import { owner, person, TeamMember } from '../fixtures/accounts'

const HOUR = 3_600_000

async function billingOf(teamId: number) {
  return await ensureTeamBilling(teamId)
}

/** A cluster row of the team's, running since `since` at `hourlyCents` per node. */
async function runningCluster(teamId: number, name: string, since: Date, hourlyCents = 10, replicas = 0) {
  const cluster = await Cluster.create({
    team_id: teamId,
    name,
    slug: name.toLowerCase().replace(/\W+/g, '-'),
    region: 'fsn1',
    size: 's-2vcpu-4gb',
    replicas,
    vcpus: 2,
    memoryMb: 4096,
    storageGb: 80,
    hourlyCents,
    hostname: `${name.toLowerCase().replace(/\W+/g, '-')}-t${teamId}.clusters.searchhq.org`,
    version: '0.1.1',
    status: 'provisioning',
    planJson: '{}',
  })
  return await markClusterRunning(cluster, since)
}

/** Pin the team's period to the current calendar month. */
async function currentMonth(teamId: number) {
  const now = new Date()
  const periodStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString()
  const periodEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59)).toISOString()
  const billing = await ensureTeamBilling(teamId)
  await billing.update({ periodStart, periodEnd, monthlySearches: 0, overageCents: 0, capAlertSentAt: null })
  return { periodStart, periodEnd, startMs: new Date(periodStart).getTime() }
}

describe('Billing and metering', () => {
  beforeAll(async () => {
    resetMemoryPool()
    configurePoolRuntime(null)
    clearOpsAlerts()
    await refreshDatabase()
  }, 60_000)

  afterEach(() => {
    configurePoolRuntime(null)
  })

  describe('search metering', () => {
    it('loses no increments when searches are recorded at once', async () => {
      const { teamId } = await owner('MeterConcurrent')
      await changeTeamPlan(teamId, 'starter')
      const results = await Promise.all(Array.from({ length: 40 }, () => recordSearchUsage(teamId, 1)))
      expect(results.every(r => r.allowed)).toBe(true)
      expect(Number((await billingOf(teamId)).monthlySearches)).toBe(40)
    })

    it('stops the free tier exactly at its limit, even for searches at once', async () => {
      const { teamId } = await owner('MeterFreeStop')
      const included = getTierSpec('free').includedSearches
      const billing = await ensureTeamBilling(teamId)
      await billing.update({ monthlySearches: included - 1 })

      const results = await Promise.all([recordSearchUsage(teamId, 1), recordSearchUsage(teamId, 1), recordSearchUsage(teamId, 1)])
      expect(results.filter(r => r.allowed).length).toBe(1)
      expect(results.find(r => !r.allowed)?.reason).toContain('Free tier')
      expect(Number((await billingOf(teamId)).monthlySearches)).toBe(included)
    })

    it('counts dedicated cluster charges against the spend cap', async () => {
      const { teamId } = await owner('MeterCapDedicated')
      await changeTeamPlan(teamId, 'starter')
      const { startMs } = await currentMonth(teamId)
      const starter = getTierSpec('starter')
      // Room for exactly one overage block on top of the plan fee.
      await updateTeamSpendCap(teamId, starter.monthlyCents + starter.overageCentsPer100k)
      clearOpsAlerts()
      expect((await recordSearchUsage(teamId, starter.includedSearches + 1)).allowed).toBe(true)

      // A cluster that has run a few hours eats that room.
      await runningCluster(teamId, 'Cap Eater', new Date(Math.max(startMs, Date.now() - 5 * HOUR)))
      const refused = await recordSearchUsage(teamId, 1)
      expect(refused.allowed).toBe(false)
      expect(refused.reason).toContain('spend cap')

      // One alert for the period, delivered, however many searches are refused.
      await recordSearchUsage(teamId, 1)
      const alerts = listRecentOpsAlerts(teamId).filter(a => a.category === 'billing')
      expect(alerts.length).toBe(1)
      expect(alerts[0]!.delivered).toBe(true)
      expect((await billingOf(teamId)).capAlertSentAt).toBeTruthy()
    })
  })

  describe('dedicated cluster ledger', () => {
    it('bills each cluster its own hours, not the team total times every cluster', async () => {
      const { teamId } = await owner('LedgerTwo')
      const { startMs } = await currentMonth(teamId)
      // Two and a half hours ago, so the count cannot tick over mid-test.
      const since = new Date(Math.max(startMs, Date.now() - 2.5 * HOUR))
      const hours = Math.ceil((Date.now() - since.getTime()) / HOUR)
      await runningCluster(teamId, 'Ledger A', since, 10)
      await runningCluster(teamId, 'Ledger B', since, 45, 1)

      const preview = await calculateInvoicePreview(await billingOf(teamId), teamId)
      const a = preview.lineItems.find(l => l.code === 'cluster.ledger-a')!
      const b = preview.lineItems.find(l => l.code === 'cluster.ledger-b')!
      expect(a.quantity).toBe(hours)
      expect(a.amountCents).toBe(hours * 10)
      expect(b.unitCents).toBe(90)
      expect(b.amountCents).toBe(hours * 90)
    })

    it('bills a destroyed cluster for the hours it ran and a resize only from then on', async () => {
      const { teamId } = await owner('LedgerLifecycle')
      const { startMs } = await currentMonth(teamId)
      const since = new Date(Math.max(startMs, Date.now() - 4 * HOUR))
      const cluster = await runningCluster(teamId, 'Ledger Resize', since, 10)

      // Resized two hours in: from 10 to 22 cents per hour.
      const resizedAt = new Date(since.getTime() + 2 * HOUR)
      await cluster.update({ hourlyCents: 22, size: 'm-4vcpu-8gb' })
      await repriceClusterSegment((await Cluster.find(cluster.id))!, resizedAt)
      // Destroyed an hour after that.
      await closeClusterSegment(Number(cluster.id), new Date(resizedAt.getTime() + HOUR))

      const lines = (await calculateInvoicePreview(await billingOf(teamId), teamId)).lineItems.filter(l => l.code === 'cluster.ledger-resize')
      expect(lines.map(l => [l.unitCents, l.quantity])).toEqual([[10, 2], [22, 1]])
    })

    it('does not bill a cluster that never came up', async () => {
      const { teamId } = await owner('LedgerPending')
      await currentMonth(teamId)
      const cluster = await Cluster.create({ team_id: teamId, name: 'Never Up', slug: 'never-up', region: 'fsn1', size: 's-2vcpu-4gb', replicas: 0, vcpus: 2, memoryMb: 4096, storageGb: 80, hourlyCents: 10, hostname: `never-up-t${teamId}.clusters.searchhq.org`, version: '0.1.1', status: 'provisioning', planJson: '{}' })
      // A segment can be opened only once, and closing one that never opened is harmless.
      await closeClusterSegment(Number(cluster.id))
      expect((await calculateInvoicePreview(await billingOf(teamId), teamId)).lineItems.some(l => l.code === 'cluster.never-up')).toBe(false)
      const first = await openClusterSegment(cluster)
      expect(Number((await openClusterSegment(cluster)).id)).toBe(Number(first.id))
    })
  })

  describe('periods', () => {
    it('creates one billing row when a team is first seen twice at once', async () => {
      const { teamId } = await owner('PeriodFirstAccess')
      const rows = await Promise.all([ensureTeamBilling(teamId), ensureTeamBilling(teamId), ensureTeamBilling(teamId)])
      expect(new Set(rows.map(r => Number(r.id))).size).toBe(1)
      expect((await TeamBilling.where('team_id', teamId).get()).length).toBe(1)
    })

    it('keeps the closed period and lists it with the invoices, once', async () => {
      const { user, teamId } = await owner('PeriodHistory')
      await changeTeamPlan(teamId, 'starter')
      await currentMonth(teamId)
      await recordSearchUsage(teamId, getTierSpec('starter').includedSearches + 150_000)
      const before = await billingOf(teamId)

      const nextMonth = new Date(new Date(String(before.periodEnd)).getTime() + 60_000)
      await Promise.all([ensureTeamBilling(teamId, nextMonth), ensureTeamBilling(teamId, nextMonth)])

      const periods = await BillingPeriod.where('team_id', teamId).get()
      expect(periods.length).toBe(1)
      expect(String(periods[0]!.periodStart)).toBe(String(before.periodStart))
      expect(Number(periods[0]!.searches)).toBe(getTierSpec('starter').includedSearches + 150_000)
      expect(Number(periods[0]!.overageCents)).toBe(2 * getTierSpec('starter').overageCentsPer100k)
      expect(Number((await billingOf(teamId)).monthlySearches)).toBe(0)

      const invoices = (await (await actingAs(user).get('/api/billing/invoices')).json<any>()).data
      expect(invoices.map((i: any) => i.status)).toEqual(['upcoming', 'closed'])
      expect(invoices[1].totalCents).toBe(getTierSpec('starter').monthlyCents + 2 * getTierSpec('starter').overageCentsPer100k)
    })
  })

  describe('plan changes', () => {
    it('leaves the plan alone when a namespace cannot take the new quotas', async () => {
      const { user, teamId } = await owner('PlanRollback')
      expect((await actingAs(user).post('/api/projects', { name: 'Rollback App' })).status).toBe(201)
      // An engine nobody listens on: the first namespace update fails.
      configurePoolRuntime({ url: 'http://127.0.0.1:9', adminKey: 'zs_unreachable' })
      let threw = false
      try {
        await changeTeamPlan(teamId, 'growth')
      }
      catch {
        threw = true
      }
      configurePoolRuntime(null)
      expect(threw).toBe(true)
      expect(String((await billingOf(teamId)).planTier)).toBe('free')
    })

    it('never grants a paid tier from the plan endpoint, even with paid tiers open', async () => {
      const { user } = await owner('PlanCheckout')
      const pool = config.searchhq.pool as { paidTiersEnabled: boolean }
      pool.paidTiersEnabled = true
      try {
        const res = await actingAs(user).post('/api/billing/plan', { plan: 'growth' })
        expect(res.status).toBe(402)
        expect(String((await res.json<any>()).message ?? '')).toContain('checkout')
      }
      finally {
        pool.paidTiersEnabled = false
      }
    })
  })

  describe('who sees and changes billing', () => {
    it('lets owners, admins and billing members see it, and only owners and billing members change it', async () => {
      const { teamId } = await owner('BillingRoles')
      const members: Record<string, any> = {}
      for (const role of ['admin', 'billing', 'member', 'viewer']) {
        members[role] = await person(`${role} BillingRoles`)
        await TeamMember.create({ team_id: teamId, user_id: members[role].id, role, status: 'active' })
      }
      await changeTeamPlan(teamId, 'starter')

      expect((await actingAs(members.admin).get('/api/billing')).status).toBe(200)
      expect((await actingAs(members.billing).get('/api/billing/invoices')).status).toBe(200)
      expect((await actingAs(members.member).get('/api/billing')).status).toBe(403)
      expect((await actingAs(members.viewer).get('/api/billing/invoices')).status).toBe(403)

      expect((await actingAs(members.billing).patch('/api/billing/spend-cap', { spend_cap_cents: 9000 })).status).toBe(200)
      expect((await actingAs(members.admin).patch('/api/billing/spend-cap', { spend_cap_cents: 9000 })).status).toBe(403)
    })
  })

  describe('playground and API traffic', () => {
    async function seededProject(name: string) {
      const { user, teamId } = await owner(name)
      const created = await (await actingAs(user).post('/api/projects', { name: `${name} App` })).json<any>()
      const project = (await Project.where('uuid', created.data.uuid ?? created.data.id).first()) ?? (await Project.find(created.data.id))!
      await createCollection(project, { name: 'items', fields: ['title'] })
      await upsertDocuments(project, 'items', [{ id: '1', title: 'quantum widget' }])
      return { user, teamId, project, projectRef: created.data.uuid ?? created.data.id }
    }

    it('refuses viewers, and a search over the limit never reaches the engine', async () => {
      const { user, teamId, project, projectRef } = await seededProject('PlaygroundLimit')
      const viewer = await person('viewer PlaygroundLimit')
      await TeamMember.create({ team_id: teamId, user_id: viewer.id, role: 'viewer', status: 'active' })
      expect((await actingAs(viewer).post(`/api/projects/${projectRef}/collections/items/search`, { q: 'quantum' })).status).toBe(403)

      const billing = await ensureTeamBilling(teamId)
      await billing.update({ monthlySearches: getTierSpec('free').includedSearches })
      const before = Number((await PoolNamespace.where('project_id', Number(project.id)).first())!.engineSearchesSeen)
      expect((await actingAs(user).post(`/api/projects/${projectRef}/collections/items/search`, { q: 'quantum' })).status).toBe(429)
      await syncPoolUsage()
      expect(Number((await PoolNamespace.where('project_id', Number(project.id)).first())!.engineSearchesSeen)).toBe(before)
    })

    it('bills searches made straight against the pool, and playground searches once', async () => {
      const { user, teamId, project, projectRef } = await seededProject('PoolTraffic')
      await syncPoolUsage()
      const start = Number((await billingOf(teamId)).monthlySearches)

      // Two in the playground, billed as they run.
      for (let i = 0; i < 2; i++)
        expect((await actingAs(user).post(`/api/projects/${projectRef}/collections/items/search`, { q: 'quantum' })).status).toBe(200)
      // Three from the customer's app, which the control plane never sees.
      for (let i = 0; i < 3; i++)
        await searchCollection(project, 'items', { q: 'widget' })
      expect(Number((await billingOf(teamId)).monthlySearches)).toBe(start + 2)

      const synced = await syncPoolUsage()
      expect(synced.failed).toBe(0)
      expect(Number((await billingOf(teamId)).monthlySearches)).toBe(start + 5)
      // A second sync with nothing new bills nothing.
      await syncPoolUsage()
      expect(Number((await billingOf(teamId)).monthlySearches)).toBe(start + 5)
    })

    it('gives back a playground search that failed', async () => {
      const { user, teamId, projectRef } = await seededProject('PlaygroundRefund')
      const start = Number((await billingOf(teamId)).monthlySearches)
      expect((await actingAs(user).post(`/api/projects/${projectRef}/collections/missing/search`, { q: 'x' })).status).toBe(404)
      expect(Number((await billingOf(teamId)).monthlySearches)).toBe(start)
    })
  })

  describe('cluster creation', () => {
    it('starts clusters as provisioning, and refuses one past the team limit or at the spend cap', async () => {
      const { user, teamId } = await owner('ClusterLimits')
      await changeTeamPlan(teamId, 'starter')
      const body = { name: 'Limit One', size: 's-2vcpu-4gb', region: 'fsn1', replicas: 0 }

      const first = await actingAs(user).post('/api/clusters', body)
      expect(first.status).toBe(201)
      expect((await first.json<any>()).data.status).toBe('provisioning')

      const clusters = config.searchhq.clusters as { maxPerTeam: number }
      const max = clusters.maxPerTeam
      clusters.maxPerTeam = 1
      try {
        expect((await actingAs(user).post('/api/clusters', { ...body, name: 'Limit Two' })).status).toBe(409)
      }
      finally {
        clusters.maxPerTeam = max
      }

      await updateTeamSpendCap(teamId, getTierSpec('starter').monthlyCents)
      expect((await actingAs(user).post('/api/clusters', { ...body, name: 'Limit Three' })).status).toBe(402)
    })
  })
})
