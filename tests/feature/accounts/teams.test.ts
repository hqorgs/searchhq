import type { Role } from '../../fixtures/accounts'
import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { config } from '@stacksjs/config'
import { db } from '@stacksjs/database'
import { actingAs, featureTest } from '@stacksjs/testing'
import { refreshDatabase } from '@stacksjs/testing/database'
import { allowManyProjects, ROLES, TeamMember, teamWithRoles } from '../../fixtures/accounts'

let acme: Awaited<ReturnType<typeof teamWithRoles>>
let globex: Awaited<ReturnType<typeof teamWithRoles>>

async function project(as: { id: number }, name: string): Promise<string> {
  const res = await actingAs(as).post('/api/projects', { name })
  expect(res.status).toBe(201)
  return String((await res.json<{ data: { uuid: string } }>()).data.uuid)
}

describe('teams', () => {
  afterAll(allowManyProjects())
  beforeAll(async () => {
    await refreshDatabase()
    acme = await teamWithRoles('Acme')
    globex = await teamWithRoles('Globex')
  }, 60_000)

  describe('GET /api/team', () => {
    it('tells each role exactly what config/searchhq.ts lets it do', async () => {
      const matrix = config.searchhq.teamPermissions as Record<string, readonly string[]>
      for (const role of ROLES) {
        const res = await actingAs(acme.people[role]).get('/api/team')
        expect(res.status).toBe(200)
        const { data } = await res.json<{ data: any }>()
        expect(data.team).toMatchObject({ id: acme.id, name: 'Acme' })
        expect(data.role).toBe(role)
        for (const [permission, roles] of Object.entries(matrix))
          expect(data.permissions[permission]).toBe(roles.includes(role))
      }
    })

    it('lists every team of a person in two, marking the current one', async () => {
      const both = acme.people.viewer
      await TeamMember.create({ team_id: globex.id, user_id: both.id, role: 'admin', status: 'active' })
      const { data } = await (await actingAs(both).get('/api/team')).json<{ data: any }>()
      expect(data.teams.map((t: any) => t.name)).toEqual(['Acme', 'Globex'])
      expect(data.teams.filter((t: any) => t.current).length).toBe(1)
      expect(data.teams.find((t: any) => t.id === globex.id).role).toBe('admin')
      await db.deleteFrom('team_members').where('team_id', '=', globex.id).where('user_id', '=', both.id).execute()
    })

    it('requires sign-in', async () => {
      expect((await featureTest().get('/api/team')).status).toBe(401)
    })
  })

  describe('what each role may do', () => {
    const expected: Record<Role, { list: number, createProject: number, createKey: number, settings: number, audit: number }> = {
      owner: { list: 200, createProject: 201, createKey: 201, settings: 200, audit: 200 },
      admin: { list: 200, createProject: 201, createKey: 201, settings: 200, audit: 200 },
      billing: { list: 403, createProject: 403, createKey: 403, settings: 403, audit: 403 },
      member: { list: 200, createProject: 201, createKey: 201, settings: 403, audit: 403 },
      viewer: { list: 200, createProject: 403, createKey: 403, settings: 403, audit: 403 },
    }

    it('lets viewers look, members build, and owners and admins run the team', async () => {
      const shared = await project(globex.people.owner, 'Shared')
      for (const role of ROLES) {
        const as = globex.people[role]
        const want = expected[role]
        expect((await actingAs(as).get('/api/projects')).status).toBe(want.list)
        expect((await actingAs(as).get(`/api/projects/${shared}/keys`)).status).toBe(want.list)
        expect((await actingAs(as).post('/api/projects', { name: `By ${role}` })).status).toBe(want.createProject)
        expect((await actingAs(as).post(`/api/projects/${shared}/keys`, { name: `By ${role}`, type: 'search' })).status).toBe(want.createKey)
        expect((await actingAs(as).patch('/api/team/settings', {})).status).toBe(want.settings)
        expect((await actingAs(as).get('/api/audit-log')).status).toBe(want.audit)
      }
    })
  })

  describe('team settings', () => {
    it('shows every member the settings and the projects a default may be chosen from', async () => {
      const team = await teamWithRoles('Settled')
      const uuid = await project(team.people.owner, 'Website')
      const res = await actingAs(team.people.viewer).get('/api/team/settings')
      expect(res.status).toBe(200)
      const { data } = await res.json<{ data: any }>()
      expect(data).toMatchObject({ id: team.id, name: 'Settled', default_project: uuid })
      expect(data.projects).toContainEqual({ uuid, name: 'Website' })
    })

    it('lets an admin choose the default project, and files the change', async () => {
      const team = await teamWithRoles('Chosen')
      const first = await project(team.people.owner, 'Website')
      const uuid = await project(team.people.owner, 'Mobile App')
      const res = await actingAs(team.people.admin).patch('/api/team/settings', { default_project: uuid })
      expect(res.status).toBe(200)
      expect((await res.json<{ data: any }>()).data.default_project).toBe(uuid)
      expect((await (await actingAs(team.people.viewer).get('/api/team')).json<{ data: any }>()).data.team.default_project).toBe(uuid)

      const log = await (await actingAs(team.people.owner).get('/api/audit-log?action=team.settings_updated')).json<{ data: Array<{ changes: any, actor: { user_id: number } }> }>()
      expect(log.data[0]!.changes).toEqual({ default_project: { from: first, to: uuid } })
      expect(log.data[0]!.actor.user_id).toBe(team.people.admin.id)
    })

    it('refuses another team\'s project, an archived one and a wrong type', async () => {
      const theirs = await project(globex.people.owner, 'Not Yours')
      expect((await actingAs(acme.people.owner).patch('/api/team/settings', { default_project: theirs })).status).toBe(422)
      expect((await actingAs(acme.people.owner).patch('/api/team/settings', { default_project: 42 })).status).toBe(422)
      const archived = await project(acme.people.owner, 'Old')
      await actingAs(acme.people.owner).post(`/api/projects/${archived}/archive`)
      expect((await actingAs(acme.people.owner).patch('/api/team/settings', { default_project: archived })).status).toBe(422)
    })

    it('clears the default when that project is archived', async () => {
      const uuid = await project(acme.people.owner, 'Short Lived')
      await actingAs(acme.people.owner).patch('/api/team/settings', { default_project: uuid })
      expect((await actingAs(acme.people.owner).post(`/api/projects/${uuid}/archive`)).status).toBe(200)
      expect((await (await actingAs(acme.people.owner).get('/api/team/settings')).json<{ data: any }>()).data.default_project).toBeNull()
    })
  })

  describe('the audit log', () => {
    it('shows a team only its own entries, newest first, in pages', async () => {
      for (const name of ['Audited one', 'Audited two', 'Audited three'])
        await project(acme.people.owner, name)
      const page = await (await actingAs(acme.people.owner).get('/api/audit-log?limit=2')).json<{ data: Array<{ id: number }>, next_before: number | null }>()
      expect(page.data.length).toBe(2)
      expect(page.data[0]!.id).toBeGreaterThan(page.data[1]!.id)
      expect(page.next_before).toBe(page.data[1]!.id)
      const next = await (await actingAs(acme.people.owner).get(`/api/audit-log?limit=2&before=${page.next_before}`)).json<{ data: Array<{ id: number }> }>()
      expect(next.data[0]!.id).toBeLessThan(page.next_before!)

      const acmeIds = (await db.selectFrom('activities').select(['id']).where('team_id', '=', acme.id).execute() as Array<{ id: number }>).map(row => Number(row.id))
      const all = await (await actingAs(acme.people.owner).get('/api/audit-log?limit=100')).json<{ data: Array<{ id: number }> }>()
      expect(all.data.map(entry => entry.id).sort()).toEqual(acmeIds.sort())
    })

    it('names the people in it for the actor filter, to those who may read it', async () => {
      const actors = await (await actingAs(acme.people.owner).get('/api/audit-log/actors')).json<{ data: Array<{ id: number, name: string, email: string | null }> }>()
      const inLog = new Set((await db.selectFrom('activities').select(['user_id']).where('team_id', '=', acme.id).execute() as Array<{ user_id: number | null }>).filter(row => row.user_id != null).map(row => Number(row.user_id)))
      expect(actors.data.map(actor => actor.id).sort()).toEqual([...inLog].sort())
      expect(actors.data.every(actor => actor.name.length > 0)).toBe(true)
      expect((await actingAs(acme.people.member).get('/api/audit-log/actors')).status).toBe(403)
    })

    it('refuses filters it cannot read', async () => {
      expect((await actingAs(acme.people.owner).get('/api/audit-log?action=DROP TABLE')).status).toBe(422)
      expect((await actingAs(acme.people.owner).get('/api/audit-log?limit=1000')).status).toBe(422)
      expect((await actingAs(acme.people.owner).get('/api/audit-log?from=yesterday-ish')).status).toBe(422)
    })
  })

  describe('people', () => {
    it('lets an owner invite someone, and keeps a member from doing so', async () => {
      const invited = await actingAs(acme.people.owner).post(`/api/teams/${acme.id}/invitations`, { email: 'newcomer@example.test', role: 'member' })
      expect(invited.status).toBe(201)
      expect((await actingAs(acme.people.member).post(`/api/teams/${acme.id}/invitations`, { email: 'other@example.test', role: 'member' })).status).toBe(403)
      const people = await actingAs(acme.people.owner).get(`/api/teams/${acme.id}/people`)
      expect(people.status).toBe(200)
      expect(JSON.stringify(await people.json())).toContain('newcomer@example.test')
      // Another team's owner cannot see or change this team's people.
      expect((await actingAs(globex.people.owner).get(`/api/teams/${acme.id}/people`)).status).toBe(404)
    })
  })
})
