import type { Role } from '../../fixtures/accounts'
import { beforeAll, beforeEach, describe, expect, it } from 'bun:test'
import { db } from '@stacksjs/database'
import { resetRateLimiters } from '@stacksjs/router'
import { actingAs, featureTest } from '@stacksjs/testing'
import { refreshDatabase } from '@stacksjs/testing/database'
import { beforeTeamDelete } from '../../../app/Support/erase'
import { createManagementKey, MOST_MANAGEMENT_KEYS } from '../../../app/Support/managementKeys'
import { allowManyProjects, TeamMember, teamWithRoles } from '../../fixtures/accounts'

/** Keys that manage a team's projects without anybody signed in. */
describe('management keys', () => {
  let team: Awaited<ReturnType<typeof teamWithRoles>>
  let other: Awaited<ReturnType<typeof teamWithRoles>>
  const json = async (response: { json: () => Promise<unknown> }) => (await response.json()) as any
  const as = (role: Role) => actingAs(team.people[role])
  const withKey = (key: string, headers: Record<string, string> = {}) => featureTest().withHeaders({ Authorization: `Bearer ${key}`, ...headers })
  const make = async (access: 'read' | 'write' | 'full', name: string = access) => (await createManagementKey(team.id, { name, access, expiresAt: null })).key

  beforeAll(async () => {
    await refreshDatabase()
    allowManyProjects()
    team = await teamWithRoles('Acme')
    other = await teamWithRoles('Globex')
  }, 60_000)
  beforeEach(async () => {
    resetRateLimiters()
    await db.deleteFrom('api_keys').where('owner_type', '=', 'Team').execute()
  })

  it('is made by an owner or admin, shown once, listed and revoked', async () => {
    const res = await as('admin').post('/api/management-keys', { name: 'CI', access: 'write' })
    expect(res.status).toBe(201)
    const { data } = await json(res)
    expect(data).toMatchObject({ name: 'CI', access: 'write', expiresAt: null })
    expect(data.key).toStartWith('searchhq_sk_')
    const list = await json(await as('owner').get('/api/management-keys'))
    expect(list.data).toHaveLength(1)
    expect(JSON.stringify(list)).not.toContain(data.key)

    expect((await withKey(data.key).get('/api/projects')).status).toBe(200)
    expect((await actingAs(other.people.owner).delete(`/api/management-keys/${data.id}`)).status).toBe(404)
    expect((await as('admin').delete(`/api/management-keys/${data.id}`)).status).toBe(200)
    expect((await withKey(data.key).get('/api/projects')).status).toBe(401)
    expect((await json(await as('owner').get('/api/management-keys'))).data).toEqual([])
    const log = await json(await as('owner').get('/api/audit-log?action=management_key.*'))
    expect(log.data.map((entry: any) => entry.action)).toEqual(['management_key.revoked', 'management_key.created'])
  })

  it('refuses a wrong access, a misspelled field, a past end and one key too many', async () => {
    const post = (body: Record<string, unknown>) => as('owner').post('/api/management-keys', body)
    expect((await post({ name: 'CI', access: 'owner' })).status).toBe(422)
    expect((await post({ name: 'CI' })).status).toBe(422)
    expect((await post({ name: '', access: 'read' })).status).toBe(422)
    expect((await post({ name: 'CI', access: 'read', expires: '2030-01-01' })).status).toBe(422)
    expect((await post({ name: 'CI', access: 'read', expires_at: '2020-01-01' })).status).toBe(422)
    for (let n = 0; n < MOST_MANAGEMENT_KEYS; n++)
      await make('read', `Key ${n}`)
    expect((await post({ name: 'One more', access: 'read' })).status).toBe(409)
  })

  it('creates a project and its keys, and the audit log names the key', async () => {
    const key = await make('write', 'Terraform')
    const made = await withKey(key).post('/api/projects', { name: 'From CI' })
    expect(made.status).toBe(201)
    const project = (await json(made)).data.uuid
    expect((await withKey(key).patch(`/api/projects/${project}`, { name: 'From CI 2' })).status).toBe(200)
    const appKey = await withKey(key).post(`/api/projects/${project}/keys`, { name: 'Site', type: 'search' })
    expect(appKey.status).toBe(201)
    expect((await withKey(key).post(`/api/projects/${project}/archive`, {})).status).toBe(200)

    const { data } = await json(await as('owner').get('/api/audit-log?actor=system'))
    const entries = data.filter((entry: any) => /^(?:project|api_key)\./.test(entry.action))
    expect(entries.map((entry: any) => entry.action)).toEqual(expect.arrayContaining(['project.created', 'project.updated', 'api_key.created', 'api_key.revoked']))
    for (const entry of entries)
      expect([entry.action, entry.actor.causer]).toEqual([entry.action, expect.stringMatching(/^ManagementKey:Terraform \(searchhq_sk_/)])
  })

  it('does what its access says and no more', async () => {
    const uuid = (await json(await as('owner').post('/api/projects', { name: 'Kept' }))).data.uuid
    const [read, write, full] = [await make('read'), await make('write'), await make('full')]
    expect((await withKey(read).get(`/api/projects/${uuid}/keys`)).status).toBe(200)
    expect((await withKey(read).post('/api/projects', { name: 'No' })).status).toBe(403)
    expect((await withKey(read).post(`/api/projects/${uuid}/keys`, { name: 'No', type: 'search' })).status).toBe(403)
    expect((await withKey(write).post(`/api/projects/${uuid}/archive`, {})).status).toBe(200)
    expect((await withKey(write).delete(`/api/projects/${uuid}`, { name: 'Kept' })).status).toBe(403)
    expect((await withKey(full).delete(`/api/projects/${uuid}`, { name: 'Kept' })).status).toBe(200)
  })

  it('reaches one team\'s projects, and nothing else of that team', async () => {
    const theirs = (await json(await actingAs(other.people.owner).post('/api/projects', { name: 'Theirs' }))).data.uuid
    const key = await make('full')
    expect((await withKey(key).get(`/api/projects/${theirs}/keys`)).status).toBe(404)
    expect(JSON.stringify(await json(await withKey(key).get('/api/projects')))).not.toContain(theirs)
    // The header that opens another of a person's teams does nothing for a key.
    expect((await withKey(key, { 'X-Team-Id': String(other.id) }).get(`/api/projects/${theirs}/keys`)).status).toBe(409)
    for (const path of ['/api/management-keys', '/api/team', '/api/team/settings', '/api/billing', '/api/clusters', '/api/audit-log', '/api/desktop/overview', `/api/teams/${team.id}`, `/api/teams/${team.id}/people`])
      expect([path, (await withKey(key).get(path)).status]).toEqual([path, 403])
    expect((await withKey(key).get('/me')).status).toBeGreaterThanOrEqual(401)
    expect((await withKey(key).post('/api/management-keys', { name: 'Another', access: 'full' })).status).toBe(403)
  })

  it('is not a project key, and a project key is not one', async () => {
    const uuid = (await json(await as('owner').post('/api/projects', { name: 'Apart' }))).data.uuid
    const projectKey = (await json(await as('owner').post(`/api/projects/${uuid}/keys`, { name: 'Server', type: 'admin' }))).data.key
    expect((await withKey(projectKey).get('/api/projects')).status).toBe(401)
    expect((await withKey(await make('full')).get('/api/v1/usage')).status).toBeGreaterThanOrEqual(401)
    expect((await withKey('searchhq_sk_nothing').get('/api/projects')).status).toBe(401)
  })

  it('works without two-factor sign-in, ends on its date, and goes with the team', async () => {
    const { key } = await createManagementKey(other.id, { name: 'Nightly', access: 'read', expiresAt: null })
    await db.updateTable('teams').set({ requires_two_factor: true } as never).where('id', '=', other.id).execute()
    expect((await withKey(key).get('/api/projects')).status).toBe(200)
    const ended = await createManagementKey(other.id, { name: 'Ended', access: 'read', expiresAt: new Date(Date.now() - 1000) })
    expect((await withKey(ended.key).get('/api/projects')).status).toBe(401)
    // Its owner needs another team to be left with.
    await TeamMember.create({ team_id: team.id, user_id: other.people.owner.id, role: 'member', status: 'active' })
    await beforeTeamDelete(other.id)
    expect((await withKey(key).get('/api/projects')).status).toBe(401)
    expect(await db.selectFrom('api_keys').select(['id']).where('owner_type', '=', 'Team').where('owner_id', '=', String(other.id)).execute()).toEqual([])
  })
})
