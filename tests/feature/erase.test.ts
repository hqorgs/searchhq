import type { Person } from '../fixtures/accounts'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'bun:test'
import { createApiKey } from '@stacksjs/auth'
import { db } from '@stacksjs/database'
import { resetRateLimiters } from '@stacksjs/router'
import { actingAs } from '@stacksjs/testing'
import { refreshDatabase } from '@stacksjs/testing/database'
import { run } from '../../app/Billing/sql'
import { projectOwner } from '../../app/Support/apiKeys'
import { purgeAgain, purgeNamespaces, watchPurges } from '../../app/Support/erase'
import { clearOpsAlerts, listRecentOpsAlerts } from '../../app/Support/opsAlerts'
import { memNamespaces } from '../../app/Support/pool/memory'
import { configurePoolRuntime, provisionProjectNamespace, resetMemoryPool } from '../../app/Support/zigSearchPool'
import Cluster from '../../app/Models/Cluster'
import Project from '../../app/Models/Project'
import { owner, person, TeamMember } from '../fixtures/accounts'

const PASSWORD = 'correct horse battery staple'

const count = (table: string, where = '1 = 1', params: unknown[] = []): number =>
  Number(run(`SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`, params)[0]!.n)

/** A project with something in every place that keeps things for one. */
async function fullProject(teamId: number, name: string) {
  const project = await Project.create({ team_id: teamId, name, slug: name.toLowerCase() } as never)
  const id = Number(project.id)
  const { namespace } = await provisionProjectNamespace({ id, team_id: teamId, uuid: project.uuid } as never)
  await createApiKey({ owner: projectOwner(id), name: 'Site', scopes: ['search'] } as never)
  run('INSERT INTO project_search_days (project_id, team_id, day, searches) VALUES (?, ?, ?, ?)', [id, teamId, '2026-12-01', 5])
  run('INSERT INTO search_query_logs (project_id, team_id, collection, query) VALUES (?, ?, ?, ?)', [id, teamId, 'shoes', 'red'])
  return { id, uuid: String(project.uuid), namespace: String(namespace) }
}

function expectGone(project: { id: number, namespace: string }): void {
  for (const table of ['project_search_days', 'search_query_logs', 'pool_namespaces'])
    expect([table, count(table, 'project_id = ?', [project.id])]).toEqual([table, 0])
  expect(count('api_keys', 'owner_type = ? AND owner_id = ?', ['Project', String(project.id)])).toBe(0)
  expect(count('projects', 'id = ?', [project.id])).toBe(0)
  expect(memNamespaces.has(project.namespace)).toBe(false)
}

describe('deleting for good', () => {
  let alice: { user: Person, teamId: number }

  beforeAll(async () => {
    await refreshDatabase()
  })
  beforeEach(async () => {
    resetRateLimiters()
    resetMemoryPool()
    alice = await owner('Alice')
  })
  afterEach(() => configurePoolRuntime(null))

  describe('a project', () => {
    it('has to be archived first, and its name typed', async () => {
      const shop = await fullProject(alice.teamId, 'Shop')
      const url = `/api/projects/${shop.uuid}`
      expect((await actingAs(alice.user).delete(url, { name: 'Shop' })).status).toBe(409)
      await actingAs(alice.user).post(`${url}/archive`, {})
      expect((await actingAs(alice.user).delete(url, { name: 'Shoe' })).status).toBe(422)
      expect(count('projects', 'id = ?', [shop.id])).toBe(1)
    })

    it('takes its documents, keys and statistics with it, and no other project\'s', async () => {
      const shop = await fullProject(alice.teamId, 'Shop')
      const blog = await fullProject(alice.teamId, 'Blog')
      await actingAs(alice.user).post(`/api/projects/${shop.uuid}/archive`, {})
      const answer = await actingAs(alice.user).delete(`/api/projects/${shop.uuid}`, { name: 'Shop' })
      expect(answer.status).toBe(200)
      expectGone(shop)
      expect(count('namespace_purges', 'purged_at IS NULL')).toBe(0)
      expect(count('projects', 'id = ?', [blog.id])).toBe(1)
      expect(memNamespaces.has(blog.namespace)).toBe(true)
      expect(count('activities', 'type = ? AND team_id = ?', ['project.deleted', alice.teamId])).toBe(1)
    })

    it('is erased from the engine later when that does not answer', async () => {
      const shop = await fullProject(alice.teamId, 'Shop')
      await actingAs(alice.user).post(`/api/projects/${shop.uuid}/archive`, {})
      let down = true
      const asked: string[] = []
      const engine = Bun.serve({
        port: 0,
        fetch(request) {
          asked.push(`${request.method} ${new URL(request.url).pathname}`)
          return down ? Response.json({ error: { message: 'busy' } }, { status: 503 }) : Response.json({ dropped: true })
        },
      })
      try {
        configurePoolRuntime({ url: `http://127.0.0.1:${engine.port}`, adminKey: 'root' })
        expect((await actingAs(alice.user).delete(`/api/projects/${shop.uuid}`, { name: 'Shop' })).status).toBe(200)
        expect(count('projects', 'id = ?', [shop.id])).toBe(0)
        expect(count('namespace_purges', 'namespace = ?', [shop.namespace])).toBe(1)
        down = false
        expect(await purgeNamespaces()).toEqual({ purged: 1, failed: 0 })
        expect(asked.at(-1)).toBe(`DELETE /v1/namespaces/${shop.namespace}`)
        expect(count('namespace_purges', 'purged_at IS NULL')).toBe(0)

        // Restored from a backup, the engine has it again.
        expect(purgeAgain(['t1-other'])).toEqual([])
        expect(purgeAgain(['t1-other', shop.namespace])).toEqual([shop.namespace])
        expect(await purgeNamespaces()).toEqual({ purged: 1, failed: 0 })

        // One the engine keeps refusing is somebody's to look at.
        down = true
        purgeAgain([shop.namespace])
        expect(await purgeNamespaces()).toEqual({ purged: 0, failed: 1 })
        clearOpsAlerts()
        await watchPurges()
        expect(listRecentOpsAlerts()).toEqual([])
        await watchPurges(Date.now() + 25 * 3_600_000)
        expect(listRecentOpsAlerts()[0]).toMatchObject({ subject: 'Deleted projects are still on the search engine', details: { namespaces: [shop.namespace] } })
        down = false
        await purgeNamespaces()
      }
      finally {
        engine.stop(true)
      }
    })
  })

  describe('a team', () => {
    const remove = (name = 'Alice Co') => actingAs(alice.user).delete(`/api/teams/${alice.teamId}`, { name, password: PASSWORD })

    beforeEach(async () => {
      const second = await owner('Second')
      await TeamMember.create({ team_id: second.teamId, user_id: alice.user.id, role: 'member', status: 'active' })
    })

    it('stays when it is the only one its owner has', async () => {
      const bob = await owner('Bob')
      const answer = await actingAs(bob.user).delete(`/api/teams/${bob.teamId}`, { name: 'Bob Co', password: PASSWORD })
      expect(answer.status).toBe(409)
      expect((await answer.json() as { message: string }).message).toContain('only team')
    })

    it('goes with everything in it', async () => {
      const shop = await fullProject(alice.teamId, 'Shop')
      run('INSERT INTO billing_periods (team_id, period_start, period_end, plan_tier, searches, overage_cents, dedicated_cents, total_cents, line_items) VALUES (?, ?, ?, ?, 0, 0, 0, 0, ?), (?, ?, ?, ?, 0, 0, 0, 2900, ?)', [
        alice.teamId, '2026-10-01', '2026-11-01', 'free', '[]', alice.teamId, '2026-11-01', '2026-12-01', 'starter', '[]',
      ])
      const answer = await remove()
      expect(answer.status).toBe(200)
      await purgeNamespaces()
      expectGone(shop)
      expect(count('teams', 'id = ?', [alice.teamId])).toBe(0)
      expect(count('billing_periods', 'team_id IS NULL AND total_cents = 2900')).toBe(1)
      expect(count('billing_periods', 'total_cents = 0')).toBe(0)
    })

    it('leaves a last invoice for the hours of a cluster it had', async () => {
      await actingAs(alice.user).get('/api/billing')
      const cluster = await Cluster.create({ team_id: alice.teamId, name: 'Past', slug: 'past', region: 'fsn1', size: 's-2vcpu-4gb', replicas: 0, vcpus: 2, memoryMb: 4096, storageGb: 80, hourlyCents: 11, hostname: `past-t${alice.teamId}.clusters.searchhq.org`, version: '0.1.1', status: 'deleted', planJson: '{}' })
      run('UPDATE clusters SET deleted_at = ? WHERE id = ?', [new Date().toISOString(), Number(cluster.id)])
      // One clock reading, so the segment is exactly three hours and never 3h and 1ms, a fourth started hour.
      const now = Date.now()
      const at = (hoursAgo: number) => new Date(now - hoursAgo * 3_600_000).toISOString()
      run('UPDATE team_billings SET period_start = ? WHERE team_id = ?', [at(48), alice.teamId])
      run('INSERT INTO cluster_usage_segments (cluster_id, team_id, size, nodes, rate_cents, running_since, started_at, ended_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [Number(cluster.id), alice.teamId, 'small', 1, 11, at(5), at(5), at(2)])
      expect((await remove()).status).toBe(200)
      expect(count('billing_periods', 'team_id IS NULL AND dedicated_cents = 33 AND total_cents = 33')).toBe(1)
    })

    it('leaves everybody in it with a team', async () => {
      const guest = await person('Guest')
      await TeamMember.create({ team_id: alice.teamId, user_id: guest.id, role: 'member', status: 'active' })
      expect((await remove()).status).toBe(200)
      expect((await actingAs(guest).get('/api/team')).status).toBe(200)

      const bob = await owner('Bob')
      const leaver = await person('Leaver')
      await TeamMember.create({ team_id: bob.teamId, user_id: leaver.id, role: 'member', status: 'active' })
      expect((await actingAs(leaver).post(`/api/teams/${bob.teamId}/leave`, {})).status).toBe(200)
      expect(count('team_members', 'user_id = ? AND role = ?', [leaver.id, 'owner'])).toBe(1)
      expect((await actingAs(leaver).get('/api/projects')).status).toBe(200)
    })

    it('stays while a cluster of its runs or a paid plan does', async () => {
      const shop = await fullProject(alice.teamId, 'Shop')
      await actingAs(alice.user).get('/api/billing')
      run('UPDATE team_billings SET plan_tier = ? WHERE team_id = ?', ['starter', alice.teamId])
      const paid = await remove()
      expect(paid.status).toBe(409)
      expect((await paid.json() as { message: string }).message).toContain('paid plan')
      expect(count('projects', 'id = ?', [shop.id])).toBe(1)
    })
  })

  describe('an account', () => {
    const remove = (user: Person) => actingAs(user).delete('/api/me', { password: PASSWORD })

    it('takes the teams nobody else is in, and leaves the others', async () => {
      const shop = await fullProject(alice.teamId, 'Shop')
      const bob = await owner('Bob')
      const shared = await fullProject(bob.teamId, 'Shared')
      await TeamMember.create({ team_id: bob.teamId, user_id: alice.user.id, role: 'member', status: 'active' })

      expect((await remove(alice.user)).status).toBe(200)
      expect(count('gdpr_requests', "type = 'erasure' AND subject_id = ?", [alice.user.id])).toBe(1)
      // The engine is told by the job, outside the account's transaction.
      expect(memNamespaces.has(shop.namespace)).toBe(true)
      await purgeNamespaces()
      expectGone(shop)
      expect(count('teams', 'id = ?', [alice.teamId])).toBe(0)
      expect(count('projects', 'id = ?', [shared.id])).toBe(1)
      expect(count('team_members', 'team_id = ?', [bob.teamId])).toBe(1)
    })

    it('can be downloaded first, which is recorded', async () => {
      const answer = await actingAs(alice.user).get('/me/data-export')
      expect(answer.status).toBe(200)
      expect(JSON.stringify(await answer.json())).toContain(String(alice.user.email))
      expect(count('gdpr_requests', "type = 'access' AND subject_id = ?", [alice.user.id])).toBe(1)
    })

    it('is refused, whole, while a team of theirs is on a paid plan', async () => {
      const shop = await fullProject(alice.teamId, 'Shop')
      await actingAs(alice.user).get('/api/billing')
      run('UPDATE team_billings SET plan_tier = ? WHERE team_id = ?', ['growth', alice.teamId])
      expect((await remove(alice.user)).status).toBe(409)
      expect(count('projects', 'id = ?', [shop.id])).toBe(1)
      const account = await db.selectFrom('users').where('id', '=', alice.user.id).select(['disabled_at']).executeTakeFirst() as { disabled_at: unknown }
      expect(account.disabled_at).toBeNull()
    })

    it('is refused for the owner of a team others are in', async () => {
      const other = await person('Carol')
      await TeamMember.create({ team_id: alice.teamId, user_id: other.id, role: 'member', status: 'active' })
      expect((await remove(alice.user)).status).toBe(409)
      expect(count('teams', 'id = ?', [alice.teamId])).toBe(1)
    })
  })
})
