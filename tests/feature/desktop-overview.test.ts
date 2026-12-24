import { beforeAll, describe, expect, it } from 'bun:test'
import { actingAs, featureTest } from '@stacksjs/testing'
import { refreshDatabase } from '@stacksjs/testing/database'
import { run } from '../../app/Billing/sql'
import Cluster from '../../app/Models/Cluster'
import { markClusterRunning } from '../../app/Support/clusters'
import { owner, teamWithRoles } from '../fixtures/accounts'

const overview = async (user: { id: number }) => (await (await actingAs(user).get('/api/desktop/overview')).json<any>()).data

beforeAll(() => refreshDatabase())

async function cluster(teamId: number, name: string) {
  return await Cluster.create({
    team_id: teamId, uuid: crypto.randomUUID(), name, slug: name.toLowerCase(), region: 'nbg1', size: 's-2vcpu-4gb',
    replicas: 0, hostname: `${name.toLowerCase()}-${teamId}.example.test`, status: 'provisioning', hourlyCents: 6, version: '0.1.1',
  } as any) as any
}

describe('GET /api/desktop/overview', () => {
  it('needs a sign-in', async () => {
    expect((await featureTest().get('/api/desktop/overview')).status).toBe(401)
  })

  it('answers the Mac app, which has a password and a token but no page or cookie jar', async () => {
    const { user } = await owner('Mac Desktop')
    const credentials = { email: user.email, password: 'correct horse battery staple' }
    const { token: csrf } = await (await featureTest().get('/api/csrf-token')).json<{ token: string }>()
    const signedIn = await featureTest().withHeaders({ 'X-CSRF-Token': csrf, 'Cookie': `X-CSRF-Token=${csrf}` }).post('/login', credentials)
    expect(signedIn.status).toBe(200)
    const { token } = await signedIn.json<{ token: string }>()
    const answer = await featureTest().withHeaders({ Authorization: `Bearer ${token}` }).get('/api/desktop/overview')
    expect(answer.status).toBe(200)
    expect((await answer.json<any>()).data.team).toBe('Mac Desktop Co')
  })

  it('answers for the caller\'s own team only', async () => {
    const ada = await owner('Ada Desktop')
    const eve = await owner('Eve Desktop')
    await cluster(ada.teamId, 'Shop')
    expect((await overview(ada.user)).clusters.map((c: any) => c.name)).toEqual(['Shop'])
    const other = await overview(eve.user)
    expect(other.team).toBe('Eve Desktop Co')
    expect(other.clusters).toEqual([])
  })

  it('charges nothing for a planned cluster and reports no alert for it', async () => {
    const { user, teamId } = await owner('Pia Desktop')
    const planned = await cluster(teamId, 'Later')
    const before = await overview(user)
    expect(before.clusters[0].status).toBe('planned')
    expect(before.usage.dedicatedHourlyCents).toBe(0)
    expect(before.alerts).toEqual([])

    await markClusterRunning(planned)
    expect((await overview(user)).usage.dedicatedHourlyCents).toBe(6)
    run('UPDATE clusters SET status = ? WHERE id = ?', ['degraded', planned.id])
    expect((await overview(user)).alerts).toMatchObject([{ severity: 'critical', subject: 'Later is degraded' }])
  })

  it('warns as the search limit comes close', async () => {
    const { user, teamId } = await owner('Lim Desktop')
    const { usage } = await overview(user)
    run('UPDATE team_billings SET monthly_searches = ? WHERE team_id = ?', [Math.ceil(usage.includedSearches * 0.9), teamId])
    expect((await overview(user)).alerts).toMatchObject([{ id: 'usage-limit', severity: 'warning' }])
  })

  it('keeps money from the roles that may not open Billing', async () => {
    const team = await teamWithRoles('Roles Desktop')
    expect((await overview(team.people.owner)).usage.dedicatedHourlyCents).toBe(0)
    const { usage } = await overview(team.people.viewer)
    expect(usage.dedicatedHourlyCents).toBeNull()
    expect(usage.plan).toBeNull()
    expect(usage.searches).toBe(0)
  })
})
