import { beforeAll, describe, expect, it } from 'bun:test'
import { actingAs, featureTest } from '@stacksjs/testing'
import { refreshDatabase } from '@stacksjs/testing/database'
import { changeTeamPlan, ensureTeamBilling, recordSearchUsage } from '../../app/Billing/billing'
import Activity from '@stacksjs/defaults/app/Models/Activity.ts'
import Cluster from '../../app/Models/Cluster'
import PoolNamespace from '../../app/Models/PoolNamespace'
import { markClusterRunning } from '../../app/Support/clusters'
import { clearOpsAlerts, listRecentOpsAlerts } from '../../app/Support/opsAlerts'
import { config } from '@stacksjs/config'
import { configurePoolRuntime, resetMemoryPool } from '../../app/Support/zigSearchPool'
import { owner } from '../fixtures/accounts'

let alice: any
let bob: any
let aliceTeam: number

/** Put a team on a cheaper plan now, as the end of its period would. */
async function moveToPlan(teamId: number, plan: string) {
  await (await ensureTeamBilling(teamId)).update({ planTier: plan, pendingPlanTier: null })
}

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
    // Dedicated clusters and Raft are plan features (routes/api.ts): Growth has both.
    await changeTeamPlan(aliceTeam, 'growth')
  }, 60_000)

  it('keeps clusters and spend caps off plans that do not include them', async () => {
    // Bob's team is on Free.
    const refused = await actingAs(bob).post('/api/clusters', { name: 'Free Cluster', size: 's-2vcpu-4gb', region: 'nbg1' })
    expect(refused.status).toBe(402)
    const body = await refused.json<any>()
    expect(String(body.message ?? body.error)).toContain('Pool Starter')
    // Seeing clusters is not a plan feature.
    expect((await actingAs(bob).get('/api/clusters')).status).toBe(200)
    expect((await actingAs(bob).patch('/api/billing/spend-cap', { spend_cap_cents: 5000 })).status).toBe(402)

    // The dashboard reads the plan to show the gate instead of a form that fails.
    const ctx = (await (await actingAs(bob).get('/api/team')).json<any>()).data
    expect(ctx.plan.tier).toBe('free')
    expect(ctx.plan.features).toContain('audit_log')
    expect(ctx.plan.features).not.toContain('byoc_clusters')
    expect((await actingAs(bob).get('/api/audit-log')).status).toBe(200)
  })

  it('needs Growth for a Raft quorum', async () => {
    const carol = await owner('ClusterCarol')
    await changeTeamPlan(carol.teamId, 'starter')
    const raft = await actingAs(carol.user).post('/api/clusters', { name: 'Raft On Starter', size: 'm-4vcpu-8gb', region: 'us-east-1', consensus: 'raft' })
    expect(raft.status).toBe(402)
    const single = await actingAs(carol.user).post('/api/clusters', { name: 'Single On Starter', size: 's-2vcpu-4gb', region: 'nbg1' })
    expect(single.status).toBe(201)
    const { data: cluster } = await single.json<any>()
    expect((await actingAs(carol.user).post(`/api/clusters/${cluster.id}/resize`, { consensus: 'raft', replicas: 2 })).status).toBe(402)

    // A team that moves down a plan can still remove what it has.
    await moveToPlan(carol.teamId, 'free')
    expect((await actingAs(carol.user).post(`/api/clusters/${cluster.id}/resize`, { size: 'm-4vcpu-8gb' })).status).toBe(402)
    expect((await actingAs(carol.user).delete(`/api/clusters/${cluster.id}`)).status).toBe(200)
  })

  it('provisions, resizes, replaces, exposes status page, and destroys a dedicated cluster', async () => {
    const created = await actingAs(alice).post('/api/clusters', {
      name: 'EU Prod',
      size: 's-2vcpu-4gb',
      region: 'nbg1',
      replicas: 1,
    })
    expect(created.status).toBe(201)
    const { data: cluster } = await created.json<any>()
    expect(cluster.hostname).toContain('eu-prod')
    expect(cluster.nodes).toBe(2)
    expect(cluster.hourlyCents).toBe(20) // 10 cents × 2 nodes
    expect(cluster.plan.action).toBe('create')
    expect(cluster.plan.steps.length).toBeGreaterThanOrEqual(4)
    // Nothing has brought its nodes up yet, so it is neither healthy nor billed.
    expect(cluster.status).toBe('provisioning')
    expect((await (await actingAs(alice).get('/api/billing')).json<any>()).data.upcomingInvoice.lineItems.some((l: any) => l.code === `cluster.${cluster.slug}`)).toBe(false)
    await markClusterRunning((await Cluster.where('uuid', cluster.id).first())!)

    // Team isolation: Bob gets 404
    expect((await actingAs(bob).get(`/api/clusters/${cluster.id}`)).status).toBe(404)

    // Public status endpoint works by uuid only, and is redacted
    const pubStatus = await featureTest().get(`/api/status/${cluster.id}`)
    expect(pubStatus.status).toBe(200)
    const statusBody = await pubStatus.json<any>()
    expect(statusBody.data.operational).toBe(true)
    expect(statusBody.data.nodes.replicas.length).toBe(1)
    for (const hidden of ['hostname', 'region', 'provider', 'version', 'slug'])
      expect(statusBody.data).not.toHaveProperty(hidden)
    expect(statusBody.data.consensus).not.toHaveProperty('peers')
    // Slugs are only unique per team, so they never resolve publicly.
    expect((await featureTest().get(`/api/status/${cluster.slug}`)).status).toBe(404)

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
      version: 'v0.1.1',
    })
    expect(replaced.status).toBe(200)
    expect((await replaced.json<any>()).data.version).toBe('0.1.1')
    // A release that does not exist, and one older than what it runs.
    for (const version of ['1.0.0', '0.1.0'])
      expect((await actingAs(alice).post(`/api/clusters/${cluster.id}/replace`, { version })).status, version).toBe(422)

    // The log says what changed, not the new value twice.
    const log = await Activity.where('type', 'cluster.resized').where('subject_id', (await Cluster.where('uuid', cluster.id).first())!.id).first()
    expect(JSON.parse(String((log as any).changes))).toEqual({ size: { from: 's-2vcpu-4gb', to: 'm-4vcpu-8gb' }, replicas: { from: 1, to: 2 } })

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
    expect((await featureTest().get(`/api/status/${cluster.id}`)).status).toBe(404)
  })

  it('provisions an AWS Graviton ARM64 multi-AZ BYOC cluster with kernel/NVMe tuning, idle-IO snapshots, and least-privilege IAM', async () => {
    const res = await actingAs(alice).post('/api/clusters', {
      name: 'MapsHQ US Prod',
      provider: 'aws',
      region: 'us-east-1',
      size: 'm-4vcpu-8gb',
      replicas: 2,
      proxy_engine: 'rpx',
    })
    expect(res.status).toBe(201)
    const { data: c } = await res.json<any>()
    expect(c.provider).toBe('aws')
    expect(c.arch).toBe('arm64')
    expect(c.estimatedCloudMonthlyUsd).toBe(106 * 3)
    expect(c.readEndpoint).toContain('read.mapshq-us-prod')
    expect(c.plan.providerInstanceType).toBe('c7g.xlarge')
    expect(c.plan.storage.volumeType).toBe('gp3')
    expect(c.plan.storage.iops).toBe(4000)
    expect(c.plan.storage.filesystem).toBe('xfs')
    expect(c.plan.storage.readAheadKb).toBe(64)
    expect(c.plan.storage.ioScheduler).toBe('none')
    expect(c.plan.topology.map((n: any) => n.az)).toEqual(['us-east-1a', 'us-east-1b', 'us-east-1c'])
    expect(c.plan.optimizations.sysctl['vm.max_map_count']).toBe('262144')
    expect(c.plan.optimizations.sysctl['net.ipv4.tcp_congestion_control']).toBe('bbr')
    expect(c.plan.optimizations.thp).toBe('madvise')
    expect(c.plan.optimizations.memorySwapMax).toBe('0')
    expect(c.plan.optimizations.oomScoreAdjust).toBe(-500)
    expect(c.plan.optimizations.sshStrategy).toBe('aws-ssm')
    expect(c.plan.optimizations.backup.ioPriority).toBe('idle')
    expect(c.plan.software).toEqual(['zig-search 0.1.1', 'AWS CLI (snapshot uploads)'])
    expect(JSON.stringify(c.plan.iamPolicy.document)).toContain('ssm:SendCommand')

    // A region the provider has no servers for, and one with older servers only.
    const plan = (region: string) => actingAs(alice).post('/api/clusters', { name: `Hetzner ${region}`, size: 'm-4vcpu-8gb', region, replicas: 2 })
    expect((await plan('fsn1')).status).toBe(422)
    const ash = (await (await plan('ash')).json<any>()).data.plan
    expect(ash.providerInstanceType).toBe('cpx31')
    expect(ash.steps.join(' ')).toContain('single datacenter')

    // Rejects mismatched provider + region
    const mismatch = await actingAs(alice).post('/api/clusters', {
      name: 'Bad Region',
      provider: 'aws',
      region: 'nbg1',
      size: 's-2vcpu-4gb',
    })
    expect(mismatch.status).toBe(422)
  })

  it('provisions and resizes a multi-writer Raft consensus quorum cluster across AZs', async () => {
    const quorum = { name: 'Raft Quorum Prod', provider: 'aws', region: 'us-east-1', size: 'm-4vcpu-8gb', consensus: 'raft' }
    // An even number of nodes costs more and survives no more failures: refused, not rounded.
    for (const replicas of [0, 1, 3, 5])
      expect((await actingAs(alice).post('/api/clusters', { ...quorum, replicas })).status, String(replicas)).toBe(422)
    const res = await actingAs(alice).post('/api/clusters', { ...quorum, replicas: 2 })
    expect(res.status).toBe(201)
    const { data: c } = await res.json<any>()
    expect(c.consensus.mode).toBe('raft')
    expect(c.consensus.voters).toBe(3)
    expect(c.consensus.quorumSize).toBe(2)
    expect(c.consensus.writeForwarding).toBe(true)
    expect(c.nodes).toBe(3)
    expect(c.readEndpoint).toBeNull()
    expect(c.plan.topology.map((n: any) => [n.role, n.raftNodeId, n.az])).toEqual([
      ['raft-voter', 1, 'us-east-1a'],
      ['raft-voter', 2, 'us-east-1b'],
      ['raft-voter', 3, 'us-east-1c'],
    ])
    expect(c.plan.steps.some((s: string) => s.includes('/v1/raft/*'))).toBe(true)

    // Status payload reports Raft leader + followers
    const statusRes = await featureTest().get(`/api/status/${c.id}`)
    expect(statusRes.status).toBe(200)
    const statusBody = await statusRes.json<any>()
    expect(statusBody.data.consensus.mode).toBe('raft')
    expect(statusBody.data.nodes.primary.role).toBe('raft-leader')
    expect(statusBody.data.nodes.replicas.map((r: any) => r.role)).toEqual(['raft-follower', 'raft-follower'])

    // Resizing preserves Raft consensus mode
    const resized = await actingAs(alice).post(`/api/clusters/${c.id}/resize`, { size: 'l-8vcpu-16gb' })
    expect(resized.status).toBe(200)
    const resizedData = (await resized.json<any>()).data
    expect(resizedData.consensus.mode).toBe('raft')
    expect(resizedData.consensus.voters).toBe(3)
    expect(resizedData.plan.steps.some((s: string) => s.includes('rolling Raft voter replacement'))).toBe(true)
  })

  it('keeps paid tiers shut on the API while they are closed, and syncs quotas, spend cap and ops alert', async () => {
    // A team of its own: the cluster tests need Alice's to stay on Growth.
    const { user: dana, teamId: danaTeam } = await owner('BillingDana')
    const proj = await (await actingAs(dana).post('/api/projects', { name: 'Billing Demo' })).json<any>()
    const nsBefore = await PoolNamespace.where('project_id', Number(proj.data.id)).first()
    expect(nsBefore?.planTier).toBe('free')
    expect(Number(nsBefore?.searchesPerSecond)).toBe(10)

    // Closed, the public API sells nothing.
    const pool = config.searchhq.pool as { paidTiersEnabled: boolean }
    const open = pool.paidTiersEnabled
    pool.paidTiersEnabled = false
    const gated = await actingAs(dana).post('/api/billing/plan', { plan: 'starter' })
    expect(gated.status).toBe(409)
    const gatedBody = await gated.json<any>()
    expect(String(gatedBody.message ?? gatedBody.error)).toContain('coming soon')

    const summary = (await (await actingAs(dana).get('/api/billing')).json<any>()).data
    expect(summary.paidTiersEnabled).toBe(false)
    expect(summary.availablePlans.find((p: any) => p.id === 'starter').comingSoon).toBe(true)
    pool.paidTiersEnabled = open

    // Verify underlying plan upgrade + quota sync + spend cap + ops alerting
    await changeTeamPlan(danaTeam, 'starter')
    const nsAfter = await PoolNamespace.where('project_id', Number(proj.data.id)).first()
    expect(nsAfter?.planTier).toBe('starter')
    expect(Number(nsAfter?.searchesPerSecond)).toBe(100)

    // The starter fee (2900), one overage block (150) and 50 cents: room for one block, not two.
    const capRes = await actingAs(dana).patch('/api/billing/spend-cap', { spend_cap_cents: 3100 })
    expect(capRes.status).toBe(200)

    // Recording 1,050,000 searches pushes overage to 150 cents (total 3050 <= 3100 cap) -> allowed and invoiced
    const withinCap = await recordSearchUsage(danaTeam, 1_050_000)
    expect(withinCap.allowed).toBe(true)

    // Recording another 100,000 pushes projected total to 3200 > 3100 cap -> blocked + ops alert emitted without inflating overage
    const metered = await recordSearchUsage(danaTeam, 100_000)
    expect(metered.allowed).toBe(false)
    expect(metered.reason).toContain('spend cap')
    const alerts = listRecentOpsAlerts(danaTeam)
    expect(alerts.some(a => a.category === 'billing' && a.to.includes('@'))).toBe(true)

    // Invoices endpoint lists upcoming invoice with overage line item from the allowed usage
    const inv = await (await actingAs(dana).get('/api/billing/invoices')).json<any>()
    expect(inv.data.length).toBe(1)
    expect(inv.data[0].lineItems.some((l: any) => l.code === 'pool.overage')).toBe(true)
  })
})
