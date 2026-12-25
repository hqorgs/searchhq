import type { Person } from '../../fixtures/accounts'
import { beforeAll, beforeEach, describe, expect, it } from 'bun:test'
import { db } from '@stacksjs/database'
import { resetRateLimiters } from '@stacksjs/router'
import { actingAs } from '@stacksjs/testing'
import { refreshDatabase } from '@stacksjs/testing/database'
import { owner, teamWithRoles } from '../../fixtures/accounts'

/** A team that asks everyone for two-factor sign-in. */
describe('a team that requires two-factor sign-in', () => {
  const json = async (response: { json: () => Promise<unknown> }) => (await response.json()) as any
  const setTwoFactor = async (person: Person, on: boolean) => void await db.updateTable('users').set({ two_factor_enabled: on } as never).where('id', '=', person.id).execute()

  beforeAll(() => refreshDatabase(), 60_000)
  beforeEach(() => resetRateLimiters())

  it('is turned on by somebody who uses it, and says who does not', async () => {
    const { id, people } = await teamWithRoles('Careful')
    const save = (as: Person, on: unknown) => actingAs(as).patch('/api/team/settings', { requires_two_factor: on })
    expect((await save(people.member, true)).status).toBe(403)
    const locked = await save(people.admin, true)
    expect(locked.status).toBe(422)
    expect((await json(locked)).message).toContain('your own account')
    expect((await save(people.admin, 'yes')).status).toBe(422)

    await setTwoFactor(people.admin, true)
    const { data } = await json(await save(people.admin, true))
    expect(data.requires_two_factor).toBe(true)
    expect(data.without_two_factor).toHaveLength(4)
    const log = await json(await actingAs(people.admin).get('/api/audit-log?action=team.settings_updated'))
    expect(log.data[0].changes.requires_two_factor).toEqual({ from: false, to: true })
    expect(await db.selectFrom('teams').select(['id']).where('id', '=', id).execute()).toHaveLength(1)
  })

  it('shuts out whoever has not set it up, until they do', async () => {
    const { id, people } = await teamWithRoles('Locked')
    await setTwoFactor(people.owner, true)
    expect((await actingAs(people.admin).get('/api/projects')).status).toBe(200)
    expect((await actingAs(people.admin).get(`/api/teams/${id}/people`)).status).toBe(200)
    expect((await actingAs(people.owner).patch('/api/team/settings', { requires_two_factor: true })).status).toBe(200)

    for (const path of ['/api/projects', '/api/billing', '/api/audit-log', '/api/team/settings', '/api/desktop/overview', `/api/teams/${id}`, `/api/teams/${id}/people`]) {
      const refused = await actingAs(people.admin).get(path)
      expect([path, refused.status]).toEqual([path, 403])
      expect((await json(refused)).message).toContain('two-factor')
    }
    expect((await actingAs(people.admin).post(`/api/teams/${id}/invitations`, { email: 'friend@example.test', role: 'admin' })).status).toBe(403)
    expect((await actingAs(people.admin).patch(`/api/teams/${id}`, { name: 'Taken' })).status).toBe(403)

    // What they need to put it right stays open.
    const context = await json(await actingAs(people.admin).get('/api/team'))
    expect(context.data).toMatchObject({ needs_two_factor: true, team: { name: 'Locked' } })
    expect((await actingAs(people.admin).get('/two-factor')).status).toBe(200)

    await setTwoFactor(people.admin, true)
    expect((await actingAs(people.admin).get('/api/projects')).status).toBe(200)
    expect((await json(await actingAs(people.admin).get('/api/team'))).data.needs_two_factor).toBe(false)
    expect((await json(await actingAs(people.admin).get('/api/team/settings'))).data.without_two_factor).toHaveLength(3)
  })

  it('lets them leave, and tells an outsider nothing', async () => {
    const { id, people } = await teamWithRoles('Leavers')
    await setTwoFactor(people.owner, true)
    await actingAs(people.owner).patch('/api/team/settings', { requires_two_factor: true })
    const outsider = await owner('Outsider')
    expect((await actingAs(outsider.user).get(`/api/teams/${id}/people`)).status).toBe(404)
    expect((await actingAs(people.viewer).post(`/api/teams/${id}/leave`, {})).status).toBe(200)
  })

  it('shows only its managers who is missing it', async () => {
    const { people } = await teamWithRoles('Named')
    expect((await json(await actingAs(people.viewer).get('/api/team/settings'))).data.without_two_factor).toEqual([])
    expect((await json(await actingAs(people.owner).get('/api/team/settings'))).data.without_two_factor).toHaveLength(5)
  })
})
