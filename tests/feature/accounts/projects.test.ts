import type { Person } from '../../fixtures/accounts'
import { beforeAll, describe, expect, it } from 'bun:test'
import { config } from '@stacksjs/config'
import { db } from '@stacksjs/database'
import { withCsrfHeader } from '@stacksjs/browser/composables/csrf'
import { actingAs, featureTest } from '@stacksjs/testing'
import { refreshDatabase } from '@stacksjs/testing/database'
import Project from '../../../app/Models/Project'
import { requireRoomForProject } from '../../../app/Support/projects'
import { owner, Team, TeamMember, User } from '../../fixtures/accounts'

let alice: Person
let bob: Person

describe('projects', () => {
  beforeAll(async () => {
    await refreshDatabase()
    const a = await owner('Alice')
    const b = await owner('Bob')
    alice = a.user
    bob = b.user
  }, 60_000)

  /** A new owner, their team, and a project called `name` in it. */
  async function withProject(who: string, name: string) {
    const { user, teamId } = await owner(who)
    const res = await actingAs(user).post('/api/projects', { name })
    expect(res.status).toBe(201)
    const { data } = await res.json<{ data: { uuid: string } }>()
    return { user, teamId, row: (await Project.where('uuid', data.uuid).first())!, url: `/api/projects/${data.uuid}` }
  }
  const slugs = async (user: Person, query = '') =>
    (await (await actingAs(user).get(`/api/projects${query}`)).json<{ data: Array<{ slug: string }> }>()).data.map(p => p.slug).sort()

  it('creates a project in the requester\'s team with a unique slug', async () => {
    const { user, teamId } = await withProject('Slugs', 'Product Search')
    expect((await actingAs(user).post('/api/projects', { name: 'Product Search' })).status).toBe(201)
    const rows = await Project.where('team_id', teamId).orderBy('id', 'asc').get()
    expect(rows.map((r: any) => r.slug)).toEqual(['product-search', 'product-search-2'])
  })

  it('refuses a missing name', async () => {
    expect((await actingAs(alice).post('/api/projects', { name: '' })).status).toBe(422)
  })

  it('lists the team\'s projects, leaving archived ones out unless asked', async () => {
    const { user, url } = await withProject('Lists', 'Old')
    expect((await actingAs(user).post('/api/projects', { name: 'Current' })).status).toBe(201)
    expect(await slugs(user)).toEqual(['current', 'old'])
    expect((await actingAs(user).post(`${url}/archive`)).status).toBe(200)
    expect(await slugs(user)).toEqual(['current'])
    expect(await slugs(user, '?archived=1')).toEqual(['current', 'old'])
    // Someone else's team sees neither.
    expect(await slugs((await owner('Elsewhere')).user, '?archived=1')).toEqual([])
  })

  it('renames and archives, and an archived project changes again only once restored', async () => {
    const { user, row, url } = await withProject('Archives', 'Product Search')
    expect((await actingAs(user).patch(url, { name: 'Docs Search' })).status).toBe(200)
    expect((await Project.find(row.id))?.slug).toBe('docs-search')
    expect((await actingAs(user).post(`${url}/archive`)).status).toBe(200)
    expect((await Project.find(row.id))?.archivedAt).toBeTruthy()
    expect((await actingAs(user).patch(url, { name: 'Again' })).status).toBe(409)

    expect((await actingAs(user).post(`${url}/restore`)).status).toBe(200)
    expect((await Project.find(row.id))?.archivedAt).toBeFalsy()
    expect((await actingAs(user).patch(url, { name: 'Docs Search Again' })).status).toBe(200)
  })

  it('records who created a project in the team\'s activity feed', async () => {
    const { user, row } = await withProject('Feeds', 'Recorded')
    const feed = await db.selectFrom('activities').selectAll().where('subject_type', '=', 'Project').where('subject_id', '=', row.id).execute() as Array<{ type: string, causer: string | null }>
    expect(feed[0]!.type).toBe('project.created')
    expect(feed[0]!.causer).toBe(`User:${user.id}`)
  })

  it('hides another team\'s project (404) and requires sign-in (401)', async () => {
    const { url } = await withProject('Hidden', 'Private')
    expect((await actingAs(bob).patch(url, { name: 'Mine now' })).status).toBe(404)
    expect((await actingAs(bob).post(`${url}/archive`)).status).toBe(404)
    expect((await actingAs(bob).post(`${url}/restore`)).status).toBe(404)
    expect((await featureTest().post('/api/projects', { name: 'Anon' })).status).toBe(401)
  })

  it('makes the first project the default, and says in the log what happened to it', async () => {
    const { user } = await owner('Firsts')
    const as = () => actingAs(user)
    const defaultOf = async () => (await (await as().get('/api/team')).json<{ data: any }>()).data.team.default_project
    const make = async (name: string) => String((await (await as().post('/api/projects', { name })).json<{ data: any }>()).data.uuid)

    const first = await make('Shop')
    const second = await make('Blog')
    expect(await defaultOf()).toBe(first)
    await as().patch(`/api/projects/${first}`, { name: 'Store' })
    await as().post(`/api/projects/${first}/archive`)
    expect(await defaultOf()).toBeNull()
    await as().post(`/api/projects/${first}/restore`)

    const log = await (await as().get('/api/audit-log?action=project.*')).json<{ data: Array<{ description: string }> }>()
    expect(log.data.map(entry => entry.description)).toEqual([
      'Restored the project Store',
      'Archived the project Store',
      'Renamed the project Shop to Store',
      'Created the project Blog',
      'Created the project Shop',
    ])
    expect(second).not.toBe(first)
  })

  it('gives a new user a personal team with a default project', async () => {
    const { register } = await import('@stacksjs/auth')
    const { ensureDefaultProject, DEFAULT_PROJECT_NAME } = await import('../../../app/Listeners/Projects/CreateDefaultProject')
    await register({ email: 'carol@example.test', password: 'correct horse battery staple', name: 'Carol' })
    const carol = await User.where('email', 'carol@example.test').first()
    const membership = await TeamMember.where('user_id', carol.id).first()
    expect(membership?.role).toBe('owner')
    expect((await Team.find(membership.team_id))?.name).toBe('Carol\'s Team')

    // What the `user:registered` listener does; called directly so the test does not depend on event timing.
    expect(await ensureDefaultProject(Number(carol.id))).toBe(Number(membership.team_id))
    const projects = await Project.where('team_id', membership.team_id).get()
    expect(projects.map((p: any) => p.name)).toEqual([DEFAULT_PROJECT_NAME])
    const { data } = await (await actingAs(carol).get('/api/team')).json<{ data: { team: { default_project: string | null } } }>()
    expect(data.team.default_project).toBe(String(projects[0]!.uuid))

    // Running it again changes nothing.
    await ensureDefaultProject(Number(carol.id))
    expect((await Project.where('team_id', membership.team_id).get()).length).toBe(1)
  })

  it('gives it one project however the work of signing up overlaps', async () => {
    const { ensureDefaultProject } = await import('../../../app/Listeners/Projects/CreateDefaultProject')
    const { user, teamId } = await owner('Overlap')
    expect(await Promise.all([1, 2, 3].map(() => ensureDefaultProject(user.id)))).toEqual([teamId, teamId, teamId])
    expect(await Project.where('team_id', teamId).get()).toHaveLength(1)
  })

  it('holds a team to its plan\'s number of projects, archived ones aside', async () => {
    const { user, teamId } = await owner('Limits')
    const create = (name: string) => actingAs(user).post('/api/projects', { name })
    const max = config.searchhq.pool.tiers.free.maxProjects
    for (let i = 0; i < max; i++)
      expect((await create(`P${i}`)).status).toBe(201)
    expect((await create('One more')).status).toBe(402)
    // Two requests that both saw room: the later one is taken back.
    const late = await Project.create({ name: 'Late', slug: 'late', team_id: teamId })
    await expect(requireRoomForProject(teamId, Number(late.id))).rejects.toThrow(`${max} projects`)
    expect(await Project.where('team_id', teamId).get()).toHaveLength(max)
    const [first] = await Project.where('team_id', teamId).get()
    expect((await actingAs(user).post(`/api/projects/${first!.uuid}/archive`)).status).toBe(200)
    expect((await create('In its place')).status).toBe(201)
    expect((await actingAs(user).post(`/api/projects/${first!.uuid}/restore`)).status).toBe(402)
  })

  it('creates none for an address nobody has confirmed', async () => {
    const { user } = await owner('Unconfirmed')
    await db.updateTable('users').set({ email_verified_at: null } as never).where('id', '=', user.id).execute()
    expect((await actingAs(user).post('/api/projects', { name: 'Too early' })).status).toBe(403)
  })

  it('creates projects in the team a member switched to', async () => {
    const bobTeam = (await TeamMember.where('user_id', bob.id).first())!
    await TeamMember.create({ team_id: bobTeam.team_id, user_id: alice.id, role: 'member', status: 'active' })
    const switched = await actingAs(alice).post(`/api/teams/${bobTeam.team_id}/switch`)
    expect(switched.status).toBe(200)
    const cookie = switched.headers.get('set-cookie') ?? ''
    // A write that carries the sign-in cookie needs the CSRF token too, sent the
    // way the dashboard sends it: read from its cookie into the matching header.
    const seeded = (await featureTest().get('/api/health')).headers.getSetCookie().find(c => c.startsWith('X-CSRF-Token='))
    const cookies = [cookie, seeded!].map(c => c.split(';')[0]!).join('; ')
    expect((await actingAs(alice).withHeaders({ cookie: `${cookie.split(';')[0]}; auth-token=signed-in` }).post('/api/projects', { name: 'No token' })).status).toBe(403)
    const created = await actingAs(alice).withHeaders(withCsrfHeader({ cookie: cookies }, cookies)).post('/api/projects', { name: 'Shared' })
    expect(created.status).toBe(201)
    expect((await Project.where('slug', 'shared').first())?.team_id).toBe(bobTeam.team_id)
    // A team she is not in cannot be switched to.
    const other = await Team.create({ name: 'Elsewhere' })
    expect((await actingAs(alice).post(`/api/teams/${other.id}/switch`)).status).toBe(403)
  })
})
