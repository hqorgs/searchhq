import type { Person } from '../fixtures/accounts'
import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { db } from '@stacksjs/database'
import { actingAs, featureTest } from '@stacksjs/testing'
import { refreshDatabase } from '@stacksjs/testing/database'
import { allowManyProjects, owner, person, teamWithRoles, TeamMember } from '../fixtures/accounts'

interface Started { code: string, approveUrl: string, confirmCode: string }
interface Grant { status: string, project: { id: string, name: string }, ingestKey: string, readKey: string, dashboardUrl: string }

let alice: Person
let aliceTeam: number

async function start(app: string): Promise<Started> {
  const res = await featureTest().post('/api/cli/connect', { app })
  expect(res.status).toBe(201)
  return res.json<Started>()
}

const poll = (code: string) => featureTest().get(`/api/cli/connect/${encodeURIComponent(code)}`)
const approve = (who: Person, code: string, body: Record<string, unknown>) => actingAs(who).post(`/api/cli/connect/${encodeURIComponent(code)}/approve`, body)
const bearer = (key: string) => featureTest().withHeaders({ Authorization: `Bearer ${key}` })

/** Start a connect for `app`, approve it as Alice, and collect the keys. */
async function connected(app: string): Promise<Grant> {
  const started = await start(app)
  expect((await approve(alice, started.code, { confirm: started.confirmCode })).status).toBe(200)
  const res = await poll(started.code)
  expect(res.status).toBe(200)
  return res.json<Grant>()
}

async function teamProjects(teamId: number): Promise<Array<Record<string, unknown>>> {
  return await db.selectFrom('projects').where('team_id', '=', teamId).selectAll().execute() as Array<Record<string, unknown>>
}

afterAll(allowManyProjects())
beforeAll(async () => {
  await refreshDatabase()
  const created = await owner('Alice')
  alice = created.user
  aliceTeam = created.teamId
}, 60_000)

describe('HQ connect', () => {
  it('issues a pending code, keeping only its hash', async () => {
    const started = await start('Storefront API')
    expect(started.approveUrl).toContain(`/cli/connect?code=${encodeURIComponent(started.code)}`)
    expect(started.confirmCode).toBeTruthy()
    expect(await (await poll(started.code)).json()).toMatchObject({ status: 'pending' })

    const rows = await db.unsafe('SELECT * FROM hq_connect_codes').execute()
    expect(JSON.stringify(rows)).not.toContain(started.code)
  })

  it('refuses to approve without a signed-in, verified member who may manage keys', async () => {
    const started = await start('Refused App')
    expect((await featureTest().post(`/api/cli/connect/${started.code}/approve`, { confirm: started.confirmCode })).status).toBe(401)

    const team = await teamWithRoles('Roles Co')
    expect((await approve(team.people.viewer, started.code, { confirm: started.confirmCode })).status).toBe(403)

    const unverified = await person('Unverified')
    await TeamMember.create({ team_id: aliceTeam, user_id: unverified.id, role: 'owner', status: 'active' })
    await db.updateTable('users').set({ email_verified_at: null } as never).where('id', '=', unverified.id).execute()
    expect((await approve(unverified, started.code, { confirm: started.confirmCode })).status).toBe(403)

    // None of that provisioned anything: the code is still waiting.
    expect(await (await poll(started.code)).json()).toMatchObject({ status: 'pending' })
  })

  it('needs the confirmation code from the terminal, not just the link', async () => {
    const started = await start('Phished App')
    expect((await approve(alice, started.code, {})).status).toBe(422)
    expect((await approve(alice, started.code, { confirm: 'WRONG-1' })).status).toBe(422)
    expect(await (await poll(started.code)).json()).toMatchObject({ status: 'pending' })
    expect((await teamProjects(aliceTeam)).some(p => p.name === 'Phished App')).toBe(false)
  })

  it('lands on a team project and hands its keys over exactly once', async () => {
    const grant = await connected('Storefront API')
    expect(grant.status).toBe('approved')
    expect(grant.project.name).toBe('Storefront API')
    expect(grant.ingestKey.startsWith('searchhq_sk_')).toBe(true)
    expect(grant.readKey.startsWith('searchhq_sk_')).toBe(true)
    expect(grant.dashboardUrl).toContain(`/dashboard/keys?project=${grant.project.id}`)

    const project = (await teamProjects(aliceTeam)).find(p => p.uuid === grant.project.id)
    expect(project?.name).toBe('Storefront API')

    // The keys are ordinary project keys: listed in the dashboard by hint, never in full.
    const list = await (await actingAs(alice).get(`/api/projects/${grant.project.id}/keys`)).json<{ data: Array<{ name: string, type: string }> }>()
    expect(list.data.map(k => k.name).sort()).toEqual(['Storefront API (hq:connect ingest)', 'Storefront API (hq:connect read)'])
    expect(list.data.every(k => k.type === 'scoped')).toBe(true)
    expect(JSON.stringify(list)).not.toContain(grant.ingestKey)
    expect(JSON.stringify(await db.unsafe('SELECT * FROM hq_connect_codes').execute())).not.toContain(grant.ingestKey)
  })

  it('reuses the team project for the same app name', async () => {
    const { data: first } = await (await actingAs(alice).post('/api/projects', { name: 'Reused API' })).json<{ data: { uuid: string } }>()
    const before = (await teamProjects(aliceTeam)).length
    const grant = await connected('reused api')
    expect(grant.project).toMatchObject({ id: first.uuid, name: 'Reused API' })
    expect((await teamProjects(aliceTeam)).length).toBe(before)
  })

  it('answers expired after the keys were collected', async () => {
    const started = await start('Collected Once')
    await approve(alice, started.code, { confirm: started.confirmCode })
    expect((await poll(started.code)).status).toBe(200)
    expect(await (await poll(started.code)).json()).toMatchObject({ status: 'expired' })
    expect((await approve(alice, started.code, { confirm: started.confirmCode })).status).not.toBe(200)
  })
})

describe('HQ usage and index sync', () => {
  let grant: Grant

  beforeAll(async () => {
    grant = await connected('Docs Site')
  }, 60_000)

  it('reports the team plan meters to the read key only', async () => {
    const res = await bearer(grant.readKey).get('/api/v1/usage')
    expect(res.status).toBe(200)
    const meters = await res.json<Array<{ meter: string, used: number, limit: number | null, state: string }>>()
    expect(meters.map(m => m.meter)).toEqual(['searches', 'documents', 'collections'])
    expect(meters.find(m => m.meter === 'searches')?.limit).toBe(50_000)

    expect((await bearer(grant.ingestKey).get('/api/v1/usage')).status).toBe(401)
    expect((await featureTest().get('/api/v1/usage')).status).toBe(401)
    expect((await bearer('searchhq_sk_not_a_real_key').get('/api/v1/usage')).status).toBe(401)
  })

  it('records a sync only for a key that may write, on that key\'s own project', async () => {
    const body = { projectSlug: 'someone-elses-project', deploymentId: 'dep_42', commitSha: 'abc1234' }
    expect((await featureTest().post('/api/v1/indexes/sync', body)).status).toBe(401)
    expect((await bearer('anything-at-all').post('/api/v1/indexes/sync', body)).status).toBe(401)
    expect((await bearer(grant.readKey).post('/api/v1/indexes/sync', body)).status).toBe(403)

    const res = await bearer(grant.ingestKey).post('/api/v1/indexes/sync', body)
    expect(res.status).toBe(201)
    const data = await res.json<{ ok: boolean, id: string, project: string }>()
    // The body's project is ignored: the key decides.
    expect(data).toMatchObject({ ok: true, project: grant.project.id })

    const log = JSON.stringify(await db.unsafe('SELECT * FROM activities').execute())
    expect(log).toContain('project.index_synced')
    expect(log).toContain(data.id)
    expect(log).not.toContain(grant.ingestKey)
  })

  it('validates what a sync report carries', async () => {
    expect((await bearer(grant.ingestKey).post('/api/v1/indexes/sync', { commitSha: 'not-a-sha' })).status).toBe(422)
    expect((await bearer(grant.ingestKey).post('/api/v1/indexes/sync', { deploymentId: 'x'.repeat(200) })).status).toBe(422)
  })

  it('no longer serves the unauthenticated provisioning stubs', async () => {
    expect((await featureTest().post('/api/v1/indexes/provision', { projectSlug: 'shop' })).status).toBe(404)
    expect((await featureTest().post('/api/v1/multi-search', { q: 'shoes' })).status).toBe(404)
  })
})
