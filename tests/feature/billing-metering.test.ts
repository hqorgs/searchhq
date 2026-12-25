import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, setSystemTime } from 'bun:test'
import { config } from '@stacksjs/config'
import { resetRateLimiters } from '@stacksjs/router'
import { actingAs } from '@stacksjs/testing'
import { refreshDatabase } from '@stacksjs/testing/database'
import { calculateInvoicePreview, changeTeamPlan, closeClusterSegment, closeEndedPeriods, ensureTeamBilling, getTierSpec, openClusterSegment, recordSearchUsage, recordServedSearches, repriceClusterSegment, updateTeamSpendCap, usageLimit } from '../../app/Billing/billing'
import { billingRecipients } from '../../app/Billing/notices'
import { syncPoolUsage } from '../../app/Billing/usage-sync'
import BillingPeriod from '../../app/Models/BillingPeriod'
import Cluster from '../../app/Models/Cluster'
import ClusterUsageSegment from '../../app/Models/ClusterUsageSegment'
import PoolNamespace from '../../app/Models/PoolNamespace'
import Project from '../../app/Models/Project'
import TeamBilling from '../../app/Models/TeamBilling'
import { markClusterRunning } from '../../app/Support/clusters'
import { clearOpsAlerts, listRecentOpsAlerts } from '../../app/Support/opsAlerts'
import { configurePoolRuntime, createCollection, provisionPendingNamespaces, resetMemoryPool, searchCollection, upsertDocuments } from '../../app/Support/zigSearchPool'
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
  return { periodStart, periodEnd }
}

describe('Billing and metering', () => {
  beforeAll(async () => {
    // Mid-month: a cluster that has run for hours has to have started in this
    // period, which is not so on the first morning of a month.
    const now = new Date()
    setSystemTime(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 15, 12, 30)))
    resetMemoryPool()
    configurePoolRuntime(null)
    clearOpsAlerts()
    await refreshDatabase()
  }, 60_000)

  afterAll(() => {
    setSystemTime()
  })

  beforeEach(resetRateLimiters)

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
      await currentMonth(teamId)
      const starter = getTierSpec('starter')
      // Room for exactly one overage block on top of the plan fee.
      await updateTeamSpendCap(teamId, starter.monthlyCents + starter.overageCentsPer100k)
      clearOpsAlerts()
      expect((await recordSearchUsage(teamId, starter.includedSearches + 1)).allowed).toBe(true)

      // A cluster that has run a few hours eats that room.
      await runningCluster(teamId, 'Cap Eater', new Date(Date.now() - 5 * HOUR))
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

  describe('limit notices', () => {
    it('says how close the team is, and records one notice at 80% and one at 100%', async () => {
      const { teamId } = await owner('NoticeSteps')
      const { includedSearches } = getTierSpec('free')
      const told = async () => Number((await billingOf(teamId)).usageNoticePercent)

      await recordSearchUsage(teamId, includedSearches * 0.8 - 1)
      expect(await told()).toBe(0)
      await recordSearchUsage(teamId, 1)
      expect(await told()).toBe(80)
      expect(usageLimit(await billingOf(teamId), 0)).toMatchObject({ by: 'free', percent: 80, reached: false })
      // API traffic counts too, and cannot be refused.
      expect(await recordServedSearches(teamId, includedSearches * 0.2)).toEqual({ recorded: true, overLimit: false })
      expect(await told()).toBe(100)
      expect(usageLimit(await billingOf(teamId), 0)).toMatchObject({ percent: 100, reached: true })
    })

    it('writes to the people who manage billing, or to the billing address', async () => {
      const { user, teamId } = await owner('NoticeWho')
      const finance = await person('finance NoticeWho')
      const viewer = await person('viewer NoticeWho')
      await TeamMember.create({ team_id: teamId, user_id: finance.id, role: 'billing', status: 'active' })
      await TeamMember.create({ team_id: teamId, user_id: viewer.id, role: 'viewer', status: 'active' })
      expect((await billingRecipients(teamId)).sort()).toEqual([String(user.email), String(finance.email)].sort())
      expect(await billingRecipients(teamId, 'invoices@example.test')).toEqual(['invoices@example.test'])
    })
  })

  describe('dedicated cluster ledger', () => {
    it('bills each cluster its own hours, not the team total times every cluster', async () => {
      const { teamId } = await owner('LedgerTwo')
      await currentMonth(teamId)
      // The third hour has started, so it is billed.
      const since = new Date(Date.now() - 2.5 * HOUR)
      await runningCluster(teamId, 'Ledger A', since, 10)
      await runningCluster(teamId, 'Ledger B', since, 45, 1)

      const preview = await calculateInvoicePreview(await billingOf(teamId), teamId)
      const a = preview.lineItems.find(l => l.code === 'cluster.ledger-a')!
      const b = preview.lineItems.find(l => l.code === 'cluster.ledger-b')!
      expect(a.quantity).toBe(3)
      expect(a.amountCents).toBe(30)
      expect(b.unitCents).toBe(90)
      expect(b.amountCents).toBe(270)
    })

    it('bills a destroyed cluster for the hours it ran and a resize only from then on', async () => {
      const { teamId } = await owner('LedgerLifecycle')
      await currentMonth(teamId)
      const since = new Date(Date.now() - 4 * HOUR)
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

    it('bills a started hour once, however often the cluster is resized in it', async () => {
      const { teamId } = await owner('LedgerResizes')
      await currentMonth(teamId)
      const since = new Date(Date.now() - 10 * HOUR)
      const cluster = await runningCluster(teamId, 'Ledger Often', since, 10)
      // Three resizes in ten minutes, then an hour and a half at the last size.
      for (const [minute, cents] of [[3, 40], [6, 20], [9, 30]] as const) {
        await cluster.update({ hourlyCents: cents })
        await repriceClusterSegment((await Cluster.find(cluster.id))!, new Date(since.getTime() + minute * 60_000))
      }
      await closeClusterSegment(Number(cluster.id), new Date(since.getTime() + 90 * 60_000))

      const lines = (await calculateInvoicePreview(await billingOf(teamId), teamId)).lineItems.filter(l => l.code === 'cluster.ledger-often')
      // The first hour at the highest price it saw, the second at the price it had.
      expect(lines.map(l => [l.unitCents, l.quantity])).toEqual([[40, 1], [30, 1]])
    })

    it('keeps one open segment for a cluster, whoever asks', async () => {
      const { teamId } = await owner('LedgerOpenOnce')
      const cluster = await runningCluster(teamId, 'Ledger Once', new Date())
      await Promise.all([openClusterSegment(cluster), openClusterSegment(cluster), markClusterRunning(cluster)])
      expect((await ClusterUsageSegment.where('cluster_id', Number(cluster.id)).get()).length).toBe(1)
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

  describe('invoice details', () => {
    const details = { company_name: 'Acme GmbH', company_address: ' 1 Main St \r\n\n Berlin ', tax_id: 'de 123456789' }

    it('are kept on an invoice as they were when it closed', async () => {
      const { user, teamId } = await owner('Detailed')
      const save = (body: Record<string, unknown>) => actingAs(user).patch('/api/billing/details', body)
      expect((await save({ company_name: 'Only this' })).status).toBe(422)
      expect((await save({ ...details, tax_id: '<script>' })).status).toBe(422)
      expect((await save({ ...details, company_address: 'x'.repeat(501) })).status).toBe(422)
      const saved = await save(details)
      expect(saved.status).toBe(200)
      expect((await saved.json<any>()).data).toEqual({ companyName: 'Acme GmbH', companyAddress: '1 Main St\nBerlin', taxId: 'DE 123456789' })

      const { periodStart, periodEnd } = await billingOf(teamId)
      await ensureTeamBilling(teamId, new Date(new Date(String(periodEnd)).getTime() + 60_000))
      expect((await save({ company_name: 'Moved Ltd', company_address: null, tax_id: null })).status).toBe(200)
      const id = `inv_${teamId}_${String(periodStart).slice(0, 7)}`
      const shown = await actingAs(user).get(`/api/billing/invoices/${id}`)
      expect(shown.status).toBe(200)
      expect((await shown.json<any>()).data).toMatchObject({ id, billedTo: { companyName: 'Acme GmbH', companyAddress: '1 Main St\nBerlin', taxId: 'DE 123456789' } })
      expect((await (await actingAs(user).get('/api/billing')).json<any>()).data.billedTo.companyName).toBe('Moved Ltd')

      const other = await owner('Nosy')
      expect((await actingAs(other.user).get(`/api/billing/invoices/${id}`)).status).toBe(404)
      expect((await actingAs(other.user).get('/api/billing/invoices/nonsense')).status).toBe(404)

      // The log says that they changed, not what they are.
      const log = await (await actingAs(user).get('/api/audit-log?action=billing.details_updated')).text()
      expect(log).toContain('companyAddress')
      expect(log).not.toContain('Main St')
    })

    it('filled in later appear on an invoice that closed without any, and invoices older than two years stay in reach', async () => {
      const { user, teamId } = await owner('Longstanding')
      await ensureTeamBilling(teamId)
      for (let i = 0; i < 30; i++) {
        const start = new Date(Date.UTC(2024, i, 1))
        await BillingPeriod.create({ team_id: teamId, periodStart: start.toISOString(), periodEnd: new Date(Date.UTC(2024, i + 1, 1) - 1000).toISOString(), planTier: 'free', searches: i, overageCents: 0, dedicatedCents: 0, totalCents: 0, lineItems: '[]' } as never)
      }
      await actingAs(user).patch('/api/billing/details', details)
      const page = async (query = '') => await (await actingAs(user).get(`/api/billing/invoices${query}`)).json<any>()
      const first = await page()
      expect(first.more).toBe(true)
      expect(first.data).toHaveLength(25)
      expect(first.data[1]).toMatchObject({ id: `inv_${teamId}_2026-06`, billedTo: { companyName: 'Acme GmbH' } })
      const rest = await page(`?before=${first.data.at(-1).periodStart.slice(0, 7)}`)
      expect(rest.more).toBe(false)
      expect(rest.data.map((i: any) => i.id.slice(-7))).toEqual(['2024-06', '2024-05', '2024-04', '2024-03', '2024-02', '2024-01'])
      expect((await actingAs(user).get('/api/billing/invoices?before=2024-13')).status).toBe(422)
    })
  })

  describe('months nobody visits', () => {
    it('closes each one with its plan fee and its cluster hours', async () => {
      const { teamId } = await owner('PeriodSkipped')
      await changeTeamPlan(teamId, 'starter')
      const billing = await ensureTeamBilling(teamId)
      await billing.update({ periodStart: '2026-08-01T00:00:00.000Z', periodEnd: '2026-08-31T23:59:59.000Z', monthlySearches: 7 })
      // From half an hour before September to half an hour into October.
      const cluster = await runningCluster(teamId, 'Skipped Months', new Date('2026-08-31T23:30:00.000Z'), 10)
      await closeClusterSegment(Number(cluster.id), new Date('2026-10-01T00:30:00.000Z'))

      expect((await closeEndedPeriods(new Date('2026-11-10T00:00:00.000Z'))).failed).toBe(0)

      const periods = await BillingPeriod.where('team_id', teamId).orderBy('period_start').get()
      const fee = getTierSpec('starter').monthlyCents
      expect(periods.map((p: any) => [String(p.periodStart).slice(0, 7), Number(p.searches), Number(p.dedicatedCents), Number(p.totalCents)])).toEqual([
        // 721 hours in all, each billed in the month it starts in.
        ['2026-08', 7, 10, fee + 10],
        ['2026-09', 0, 7200, fee + 7200],
        ['2026-10', 0, 0, fee],
      ])
      const now = (await TeamBilling.where('team_id', teamId).first())!
      expect(String(now.periodStart)).toBe('2026-11-01T00:00:00.000Z')
    })
  })

  describe('plan changes', () => {
    it('starts a cheaper plan with the next period, and bills this one as it was', async () => {
      const { user, teamId } = await owner('PlanDowngrade')
      expect((await actingAs(user).post('/api/projects', { name: 'Downgrade App' })).status).toBe(201)
      await changeTeamPlan(teamId, 'scale')
      const scale = getTierSpec('scale')
      await recordSearchUsage(teamId, scale.includedSearches + 1)

      const res = (await (await actingAs(user).post('/api/billing/plan', { plan: 'free' })).json<any>()).data
      expect([res.plan.id, res.nextPlan.id]).toEqual(['scale', 'free'])
      expect(res.upcomingInvoice.totalCents).toBe(scale.monthlyCents + scale.overageCentsPer100k)
      const billing = await billingOf(teamId)
      const quotas = async () => String((await PoolNamespace.where('team_id', teamId).first())!.planTier)
      expect(await quotas()).toBe('scale')

      await ensureTeamBilling(teamId, new Date(new Date(String(billing.periodEnd)).getTime() + 60_000))
      const [closed] = await BillingPeriod.where('team_id', teamId).get()
      expect(Number(closed!.totalCents)).toBe(scale.monthlyCents + scale.overageCentsPer100k)
      const next = (await TeamBilling.where('team_id', teamId).first())!
      expect([next.planTier, next.pendingPlanTier]).toEqual(['free', null])
      // The scheduled job brings the engine's quotas in line.
      await provisionPendingNamespaces()
      expect(await quotas()).toBe('free')
    })

    it('forgets a waiting downgrade when the current plan is chosen again', async () => {
      const { teamId } = await owner('PlanKeep')
      await changeTeamPlan(teamId, 'growth')
      expect((await changeTeamPlan(teamId, 'starter')).pendingPlanTier).toBe('starter')
      expect((await changeTeamPlan(teamId, 'growth')).pendingPlanTier).toBeNull()
    })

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
      const before = pool.paidTiersEnabled
      pool.paidTiersEnabled = true
      try {
        const res = await actingAs(user).post('/api/billing/plan', { plan: 'growth' })
        expect(res.status).toBe(402)
        expect(String((await res.json<any>()).message ?? '')).toContain('checkout')
      }
      finally {
        pool.paidTiersEnabled = before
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

    it('refuses a change meant for a team another tab has switched away from', async () => {
      const { user, teamId } = await owner('BillingTabs')
      await changeTeamPlan(teamId, 'starter')
      const save = (team: number) => actingAs(user).withHeaders({ 'X-Team-Id': String(team) }).patch('/api/billing/spend-cap', { spend_cap_cents: 9000 })
      const refused = await save(teamId + 1)
      expect(refused.status).toBe(409)
      expect(JSON.stringify(await refused.json())).toContain('nothing was changed')
      expect((await billingOf(teamId)).spendCapCents).toBeNull()
      expect((await save(teamId)).status).toBe(200)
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
      expect((await actingAs(user).post(`/api/projects/${projectRef}/collections/items/search`, { q: 'quantum' })).status).toBe(402)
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

    it('counts a project\'s searches by day, whoever made them', async () => {
      const { user, project, projectRef } = await seededProject('PoolDays')
      await syncPoolUsage()
      const traffic = async () => (await (await actingAs(user).get(`/api/projects/${projectRef}/analytics`)).json<any>()).data.traffic
      const { total } = await traffic()
      // One through the engine's own API, one through the playground.
      await searchCollection(project, 'items', { q: 'widget' })
      expect((await actingAs(user).post(`/api/projects/${projectRef}/collections/items/search`, { q: 'widget' })).status).toBe(200)
      await syncPoolUsage()
      const after = await traffic()
      expect(after.total).toBe(total + 2)
      expect(after.days.length).toBe(30)
      expect(after.days.at(-1)).toEqual({ day: new Date().toISOString().slice(0, 10), searches: total + 2 })
    })

    it('leaves the counter alone when the bill cannot be written', async () => {
      const { teamId, project } = await seededProject('PoolAtomic')
      await syncPoolUsage()
      await searchCollection(project, 'items', { q: 'widget' })
      const ns = (await PoolNamespace.where('project_id', Number(project.id)).first())!
      const before = Number((await billingOf(teamId)).monthlySearches)
      let threw = false
      try {
        await recordServedSearches(teamId, 1, (query) => {
          query('UPDATE pool_namespaces SET engine_searches_seen = engine_searches_seen + 1 WHERE id = ?', [ns.id])
          throw new Error('the connection dropped')
        })
      }
      catch {
        threw = true
      }
      expect(threw).toBe(true)
      expect(Number((await PoolNamespace.find(ns.id))!.engineSearchesSeen)).toBe(Number(ns.engineSearchesSeen))
      await syncPoolUsage()
      expect(Number((await billingOf(teamId)).monthlySearches)).toBe(before + 1)
    })

    it('bills what an archived project searched since the last sync', async () => {
      const { user, teamId, project, projectRef } = await seededProject('PoolArchive')
      await syncPoolUsage()
      const start = Number((await billingOf(teamId)).monthlySearches)
      await searchCollection(project, 'items', { q: 'widget' })
      expect((await actingAs(user).post(`/api/projects/${projectRef}/archive`)).status).toBe(200)
      expect(Number((await billingOf(teamId)).monthlySearches)).toBe(start + 1)
    })

    it('tells ops once when searches have gone unmetered', async () => {
      const { project } = await seededProject('PoolUnmetered')
      const old = new Date(Date.now() - 2 * HOUR).toISOString()
      await PoolNamespace.where('project_id', Number(project.id)).update({ meteredAt: old } as any)
      configurePoolRuntime({ url: 'http://127.0.0.1:9', adminKey: 'zs_unreachable' })
      clearOpsAlerts()
      expect((await syncPoolUsage()).failed).toBeGreaterThan(0)
      await syncPoolUsage()
      expect(listRecentOpsAlerts().filter(a => a.subject.includes('not being metered')).length).toBe(1)

      configurePoolRuntime(null)
      await syncPoolUsage()
      expect((await PoolNamespace.where('project_id', Number(project.id)).first())!.meteringAlertedAt).toBeNull()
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
      const body = { name: 'Limit One', size: 's-2vcpu-4gb', region: 'nbg1', replicas: 0 }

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
