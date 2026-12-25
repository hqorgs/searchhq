import type { Person } from '../fixtures/accounts'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'bun:test'
import process from 'node:process'
import { config } from '@stacksjs/config'
import { actingAs } from '@stacksjs/testing'
import { refreshDatabase } from '@stacksjs/testing/database'
import { syncAdminPlans } from '../../app/Billing/admin-plan'
import { calculateInvoicePreview, ensureTeamBilling, openClusterSegment, recordServedSearches } from '../../app/Billing/billing'
import { run } from '../../app/Billing/sql'
import Cluster from '../../app/Models/Cluster'
import PoolNamespace from '../../app/Models/PoolNamespace'
import { configurePoolRuntime, provisionPendingNamespaces, resetMemoryPool } from '../../app/Support/zigSearchPool'
import { owner, person, TeamMember } from '../fixtures/accounts'

/** The teams of `admins` in config/auth.ts: no limits, and nothing to pay. */
const auth = config.auth as { admins?: string[] }
const before = { admins: auth.admins, env: process.env.APP_ENV }

const planOf = (teamId: number) => run('SELECT plan_tier, pending_plan_tier FROM team_billings WHERE team_id = ?', [teamId])[0]
const summary = async (user: Person) => (await (await actingAs(user).get('/api/billing')).json<any>()).data

describe('the Admin plan', () => {
  let boss: Person
  let teamId: number

  beforeAll(async () => {
    await refreshDatabase()
  }, 60_000)

  beforeEach(async () => {
    resetMemoryPool()
    run('DELETE FROM team_billings')
    ;({ user: boss, teamId } = await owner('Boss'))
    auth.admins = [boss.email]
  })

  afterEach(() => {
    process.env.APP_ENV = before.env
    configurePoolRuntime(null)
  })

  afterAll(() => {
    auth.admins = before.admins
  })

  it('goes to a team an admin owns, and to no other', async () => {
    const customer = await owner('Customer')
    // An admin who helps out in a customer's team, and one made its second owner.
    await TeamMember.create({ team_id: customer.teamId, user_id: boss.id, role: 'admin', status: 'active' })
    const pushy = await owner('Pushy')
    await TeamMember.create({ team_id: pushy.teamId, user_id: boss.id, role: 'owner', status: 'active' })
    await ensureTeamBilling(customer.teamId)
    await ensureTeamBilling(pushy.teamId)

    expect(await syncAdminPlans()).toEqual({ given: 1, ending: 0 })
    expect(planOf(teamId)).toMatchObject({ plan_tier: 'admin' })
    expect(planOf(customer.teamId)).toMatchObject({ plan_tier: 'free' })
    expect(planOf(pushy.teamId)).toMatchObject({ plan_tier: 'free' })
    expect(await syncAdminPlans()).toEqual({ given: 0, ending: 0 })
  })

  it('needs the admin\'s address to be verified', async () => {
    run('UPDATE users SET email_verified_at = NULL WHERE id = ?', [boss.id])
    expect(await syncAdminPlans()).toEqual({ given: 0, ending: 0 })
  })

  it('has no limits', async () => {
    await syncAdminPlans()
    // The Free plan has room for three.
    for (const name of ['One', 'Two', 'Three', 'Four'])
      expect((await actingAs(boss).post('/api/projects', { name })).status).toBe(201)
    for (const ns of await PoolNamespace.where('team_id', teamId).get())
      expect([ns.maxCollections, ns.maxDocuments, ns.searchesPerSecond].map(Number)).toEqual([0, 0, 0])
    expect(await recordServedSearches(teamId, 90_000_000)).toEqual({ recorded: true, overLimit: false })
    expect((await summary(boss)).limit).toBeNull()
  })

  it('bills nothing, for searches or for clusters', async () => {
    await syncAdminPlans()
    await recordServedSearches(teamId, 90_000_000)
    const cluster = await Cluster.create({ team_id: teamId, name: 'Big', slug: `big-${teamId}`, hostname: `big-${teamId}.example.test`, region: 'us-east-1', size: 's-2vcpu-4gb', replicas: 0, hourlyCents: 6, status: 'healthy', version: '0.1.1' } as never)
    await openClusterSegment(cluster as never, new Date(Date.now() - 1000))
    const invoice = await calculateInvoicePreview(await ensureTeamBilling(teamId), teamId)
    expect(invoice.totalCents).toBe(0)
    expect(invoice.lineItems.map(({ description, quantity, amountCents }) => ({ description, quantity, amountCents }))).toEqual([
      { description: 'Admin shared pool (unlimited searches)', quantity: 1, amountCents: 0 },
      { description: 'Dedicated cluster "Big" (s-2vcpu-4gb × 1 node, us-east-1)', quantity: 1, amountCents: 0 },
    ])
  })

  it('cannot buy or change a plan', async () => {
    await syncAdminPlans()
    const pool = config.searchhq.pool as { paidTiersEnabled: boolean }
    const { paidTiersEnabled } = pool
    pool.paidTiersEnabled = true
    expect((await actingAs(boss).post('/api/billing/checkout', { plan: 'starter' })).status).toBe(409)
    expect((await actingAs(boss).post('/api/billing/plan', { plan: 'free' })).status).toBe(409)
    pool.paidTiersEnabled = paidTiersEnabled
    expect(planOf(teamId)).toMatchObject({ plan_tier: 'admin', pending_plan_tier: null })
  })

  it('leaves a team that pays with what it pays for', async () => {
    await ensureTeamBilling(teamId)
    run('UPDATE team_billings SET plan_tier = ?, stripe_subscription_id = ? WHERE team_id = ?', ['starter', 'sub_paid', teamId])
    expect(await syncAdminPlans()).toEqual({ given: 0, ending: 0 })
    expect(planOf(teamId)).toMatchObject({ plan_tier: 'starter' })
  })

  it('ends with the month once the team is somebody else\'s', async () => {
    await syncAdminPlans()
    const heir = await person('Heir')
    run('UPDATE team_members SET user_id = ? WHERE team_id = ?', [heir.id, teamId])
    expect(await syncAdminPlans()).toEqual({ given: 0, ending: 1 })
    expect(planOf(teamId)).toMatchObject({ plan_tier: 'admin', pending_plan_tier: 'free' })
    expect(await syncAdminPlans()).toEqual({ given: 0, ending: 0 })

    // Back before the month is over: nothing changes after all.
    run('UPDATE team_members SET user_id = ? WHERE team_id = ?', [boss.id, teamId])
    expect(await syncAdminPlans()).toEqual({ given: 1, ending: 0 })
    expect(planOf(teamId)).toMatchObject({ plan_tier: 'admin', pending_plan_tier: null })
  })

  it('takes the limits off a project the engine already has, its key\'s rate included', async () => {
    process.env.APP_ENV = 'testing'
    const made: Array<{ id: string, rate: number }> = []
    const dropped: string[] = []
    let quota: unknown
    const engine = Bun.serve({
      port: 0,
      async fetch(req) {
        const { pathname } = new URL(req.url)
        if (req.method === 'POST' && pathname === '/v1/keys') {
          const id = `k${made.length + 1}`
          made.push({ id, rate: (await req.json() as { searches_per_second: number }).searches_per_second })
          return Response.json({ id, key: `zs_${id}` }, { status: 201 })
        }
        if (req.method === 'DELETE')
          dropped.push(pathname.split('/').at(-1)!)
        if (req.method === 'PUT')
          quota = await req.json()
        return Response.json({})
      },
    })
    configurePoolRuntime({ url: `http://127.0.0.1:${engine.port}`, adminKey: 'zs_admin' })
    try {
      run('DELETE FROM pool_namespaces')
      expect((await actingAs(boss).post('/api/projects', { name: 'Shop' })).status).toBe(201)
      await syncAdminPlans()
      expect(await provisionPendingNamespaces()).toMatchObject({ provisioned: 1, failed: 0 })
      expect(quota).toEqual({ max_collections: 0, max_documents: 0, searches_per_second: 0 })
      expect(made).toEqual([{ id: 'k1', rate: 10 }, { id: 'k2', rate: 0 }])
      expect(dropped).toEqual(['k1'])
      const row = (await PoolNamespace.where('team_id', teamId).first())!
      expect([row.engineKeyId, row.engineAdminKey]).toEqual(['k2', 'zs_k2'])
      expect(await provisionPendingNamespaces()).toMatchObject({ provisioned: 0, failed: 0 })
    }
    finally {
      engine.stop(true)
    }
  })
})
