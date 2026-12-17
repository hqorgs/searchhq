import { beforeAll, describe, expect, it } from 'bun:test'
import { actingAs, featureTest } from '@stacksjs/testing'
import { refreshDatabase } from '@stacksjs/testing/database'
import { changeTeamPlan, recordSearchUsage } from '../../app/Billing/billing'
import PoolNamespace from '../../app/Models/PoolNamespace'
import { clearOpsAlerts, listRecentOpsAlerts } from '../../app/Support/opsAlerts'
import { configurePoolRuntime, resetMemoryPool } from '../../app/Support/zigSearchPool'
import { owner } from '../fixtures/accounts'

let alice: any
let bob: any
let aliceTeam: number

describe('S3 dedicated clusters & S5 billing', () => {
  beforeAll(async () => {
    resetMemoryPool()
    configurePoolRuntime(null)
    clearOpsAlerts()
    await refreshDatabase()
    const a = await owner('ClusterAlice')
    const b = await owner('ClusterBob')
    alice = a.user
    bob = b.user
    aliceTeam = a.teamId
  }, 60_000)

  it('provisions, resizes, replaces, exposes status page, and destroys a dedicated cluster', async () => {
    const created = await actingAs(alice).post('/api/clusters', {
      name: 'EU Prod',
      size: 's-2vcpu-4gb',
      region: 'fsn1',
      replicas: 1,
    })
    expect(created.status).toBe(201)
    const { data: cluster } = await created.json<any>()
    expect(cluster.hostname).toContain('eu-prod')
    expect(cluster.nodes).toBe(2)
    expect(cluster.hourlyCents).toBe(20) // 10 cents × 2 nodes
    expect(cluster.plan.action).toBe('create')
    expect(cluster.plan.steps.length).toBeGreaterThanOrEqual(4)

    // Team isolation: Bob gets 404
    expect((await actingAs(bob).get(`/api/clusters/${cluster.id}`)).status).toBe(404)

    // Public status endpoint works by slug
    const pubStatus = await featureTest().get(`/api/status/${cluster.slug}`)
    expect(pubStatus.status).toBe(200)
    const statusBody = await pubStatus.json<any>()
    expect(statusBody.data.operational).toBe(true)
    expect(statusBody.data.nodes.replicas.length).toBe(1)

    // Resize to medium + 2 replicas
    const resized = await actingAs(alice).post(`/api/clusters/${cluster.id}/resize`, {
      size: 'm-4vcpu-8gb',
      replicas: 2,
    })
    expect(resized.status).toBe(200)
    const resizedBody = await resized.json<any>()
    expect(resizedBody.data.size).toBe('m-4vcpu-8gb')
    expect(resizedBody.data.nodes).toBe(3)
    expect(resizedBody.data.hourlyCents).toBe(66)
    expect(resizedBody.data.plan.action).toBe('resize')

    // Replace with pinned version
    const replaced = await actingAs(alice).post(`/api/clusters/${cluster.id}/replace`, {
      version: '1.0.0',
    })
    expect(replaced.status).toBe(200)
    expect((await replaced.json<any>()).data.version).toBe('1.0.0')

    // Billing upcoming invoice includes the active dedicated cluster
    const billingRes = await actingAs(alice).get('/api/billing')
    expect(billingRes.status).toBe(200)
    const billing = (await billingRes.json<any>()).data
    expect(billing.upcomingInvoice.lineItems.some((l: any) => l.code === `cluster.${cluster.slug}`)).toBe(true)

    // Destroy cluster
    const deleted = await actingAs(alice).delete(`/api/clusters/${cluster.id}`)
    expect(deleted.status).toBe(200)
    expect((await deleted.json<any>()).data.status).toBe('deleted')
    expect((await actingAs(alice).post(`/api/clusters/${cluster.id}/resize`, { size: 's-2vcpu-4gb' })).status).toBe(409)
  })

  it('marks paid subscription tiers as coming soon on API while billing engine syncs quotas, spend cap and ops alert', async () => {
    const proj = await (await actingAs(alice).post('/api/projects', { name: 'Billing Demo' })).json<any>()
    const nsBefore = await PoolNamespace.where('project_id', Number(proj.data.id)).first()
    expect(nsBefore?.planTier).toBe('free')
    expect(Number(nsBefore?.searchesPerSecond)).toBe(10)

    // Paid subscription tiers are coming soon via the public API.
    const gated = await actingAs(alice).post('/api/billing/plan', { plan: 'starter' })
    expect(gated.status).toBe(409)
    const gatedBody = await gated.json<any>()
    expect(String(gatedBody.message ?? gatedBody.error)).toContain('coming soon')

    const summary = (await (await actingAs(alice).get('/api/billing')).json<any>()).data
    expect(summary.paidTiersEnabled).toBe(false)
    expect(summary.availablePlans.find((p: any) => p.id === 'starter').comingSoon).toBe(true)

    // Verify underlying plan upgrade + quota sync + spend cap + ops alerting
    await changeTeamPlan(aliceTeam, 'starter')
    const nsAfter = await PoolNamespace.where('project_id', Number(proj.data.id)).first()
    expect(nsAfter?.planTier).toBe('starter')
    expect(Number(nsAfter?.searchesPerSecond)).toBe(100)

    // Set spend cap to $30.00 (3000 cents; starter base is 2900 cents, 1 overage block is 150 cents -> 3050 > 3000)
    const capRes = await actingAs(alice).patch('/api/billing/spend-cap', { spend_cap_cents: 3000 })
    expect(capRes.status).toBe(200)

    // Recording 1,050,000 searches pushes overage to 150 cents (total 3050 > 3000 cap) -> blocked + ops alert emitted
    const metered = await recordSearchUsage(aliceTeam, 1_050_000)
    expect(metered.allowed).toBe(false)
    expect(metered.reason).toContain('spend cap')
    const alerts = listRecentOpsAlerts(aliceTeam)
    expect(alerts.some(a => a.category === 'billing' && a.to.includes('@'))).toBe(true)

    // Invoices endpoint lists upcoming invoice with overage line item
    const inv = await (await actingAs(alice).get('/api/billing/invoices')).json<any>()
    expect(inv.data.length).toBe(1)
    expect(inv.data[0].lineItems.some((l: any) => l.code === 'pool.overage')).toBe(true)
  })
})
