import type { Person } from '../../fixtures/accounts'
import { beforeAll, describe, expect, it } from 'bun:test'
import { db } from '@stacksjs/database'
import { withCsrfHeader } from '@stacksjs/browser/composables/csrf'
import { actingAs, featureTest } from '@stacksjs/testing'
import { refreshDatabase } from '@stacksjs/testing/database'
import Project from '../../../app/Models/Project'
import { owner, Team, TeamMember, User } from '../../fixtures/accounts'

let alice: Person
let bob: Person
let aliceTeam: number

describe('projects', () => {
  beforeAll(async () => {
    await refreshDatabase()
    const a = await owner('Alice')
    const b = await owner('Bob')
    alice = a.user
    bob = b.user
    aliceTeam = a.teamId
  }, 60_000)

  it('creates a project in the requester\'s team with a unique slug', async () => {
    const first = await actingAs(alice).post('/api/projects', { name: 'Product Search' })
    expect(first.status).toBe(201)
    const second = await actingAs(alice).post('/api/projects', { name: 'Product Search' })
    expect(second.status).toBe(201)
    const rows = await Project.where('team_id', aliceTeam).orderBy('id', 'asc').get()
    expect(rows.map((r: any) => r.slug)).toEqual(['product-search', 'product-search-2'])
  })

  it('refuses a missing name', async () => {
    expect((await actingAs(alice).post('/api/projects', { name: '' })).status).toBe(422)
  })

  it('lists the team\'s projects, leaving archived ones out unless asked', async () => {
    const list = await (await actingAs(alice).get('/api/projects')).json<{ data: Array<{ slug: string }> }>()
    expect(list.data.map(p => p.slug).sort()).toEqual(['product-search', 'product-search-2'])
    expect((await (await actingAs(bob).get('/api/projects')).json<{ data: unknown[] }>()).data).toEqual([])
  })

  it('renames and archives, and an archived project cannot be changed', async () => {
    const project = await Project.where('team_id', aliceTeam).first()
    const renamed = await actingAs(alice).patch(`/api/projects/${project!.uuid}`, { name: 'Docs Search' })
    expect(renamed.status).toBe(200)
    expect((await Project.find(project!.id))?.slug).toBe('docs-search')
    expect((await actingAs(alice).post(`/api/projects/${project!.uuid}/archive`)).status).toBe(200)
    expect((await Project.find(project!.id))?.archivedAt).toBeTruthy()
    expect((await actingAs(alice).patch(`/api/projects/${project!.uuid}`, { name: 'Again' })).status).toBe(409)

    const active = await (await actingAs(alice).get('/api/projects')).json<{ data: Array<{ slug: string }> }>()
    expect(active.data.map(p => p.slug)).toEqual(['product-search-2'])
    const all = await (await actingAs(alice).get('/api/projects?archived=1')).json<{ data: unknown[] }>()
    expect(all.data.length).toBe(2)
  })

  it('records who created a project in the team\'s activity feed', async () => {
    const project = await Project.where('team_id', aliceTeam).first()
    const feed = await db.selectFrom('activities').selectAll().where('subject_type', '=', 'Project').where('subject_id', '=', project!.id).execute() as Array<{ type: string, causer: string | null }>
    expect(feed[0]!.type).toBe('project.created')
    expect(feed[0]!.causer).toBe(`User:${alice.id}`)
  })

  it('hides another team\'s project (404) and requires sign-in (401)', async () => {
    const project = await Project.where('team_id', aliceTeam).first()
    expect((await actingAs(bob).patch(`/api/projects/${project!.uuid}`, { name: 'Mine now' })).status).toBe(404)
    expect((await actingAs(bob).post(`/api/projects/${project!.uuid}/archive`)).status).toBe(404)
    expect((await actingAs(bob).post(`/api/projects/${project!.uuid}/restore`)).status).toBe(404)
    expect((await featureTest().post('/api/projects', { name: 'Anon' })).status).toBe(401)
  })

  it('restores an archived project, which then accepts changes again', async () => {
    const project = await Project.where('team_id', aliceTeam).where('slug', 'docs-search').first()
    expect((await actingAs(alice).post(`/api/projects/${project!.uuid}/restore`)).status).toBe(200)
    expect((await Project.find(project!.id))?.archivedAt).toBeFalsy()
    expect((await actingAs(alice).patch(`/api/projects/${project!.uuid}`, { name: 'Docs Search Again' })).status).toBe(200)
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
    expect(data.team.default_project).toBe(String(projects[0].uuid))

    // Running it again changes nothing.
    await ensureDefaultProject(Number(carol.id))
    expect((await Project.where('team_id', membership.team_id).get()).length).toBe(1)
  })

  it('creates projects in the team a member switched to', async () => {
    const bobTeam = (await TeamMember.where('user_id', bob.id).first())!
    await TeamMember.create({ team_id: bobTeam.team_id, user_id: alice.id, role: 'member', status: 'active' })
    const switched = await actingAs(alice).post(`/api/teams/${bobTeam.team_id}/switch`)
    expect(switched.status).toBe(200)
    const cookie = switched.headers.get('set-cookie') ?? ''
    // A write that carries cookies needs the CSRF token too, sent the way the
    // dashboard sends it: read from its cookie into the matching header.
    const seeded = (await featureTest().get('/api/health')).headers.getSetCookie().find(c => c.startsWith('X-CSRF-Token='))
    const cookies = [cookie, seeded!].map(c => c.split(';')[0]!).join('; ')
    expect((await actingAs(alice).withHeaders({ cookie: cookie.split(';')[0]! }).post('/api/projects', { name: 'No token' })).status).toBe(403)
    const created = await actingAs(alice).withHeaders(withCsrfHeader({ cookie: cookies }, cookies)).post('/api/projects', { name: 'Shared' })
    expect(created.status).toBe(201)
    expect((await Project.where('slug', 'shared').first())?.team_id).toBe(bobTeam.team_id)
    // A team she is not in cannot be switched to.
    const other = await Team.create({ name: 'Elsewhere' })
    expect((await actingAs(alice).post(`/api/teams/${other.id}/switch`)).status).toBe(403)
  })
})
