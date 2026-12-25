import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'bun:test'
import { db } from '@stacksjs/database'
import { actingAs, lastEmail, mailFake, queueFake, restoreMail, restoreQueue, sentEmails } from '@stacksjs/testing'
import { refreshDatabase } from '@stacksjs/testing/database'
import { ensureTeamBilling, getTierSpec, recordServedSearches } from '../../app/Billing/billing'
import { noticeDocuments } from '../../app/Billing/notices'
import SendKeyExpiryNotice from '../../app/Jobs/SendKeyExpiryNotice'
import SendDocumentNotice from '../../app/Jobs/SendDocumentNotice'
import SendUsageNotice from '../../app/Jobs/SendUsageNotice'
import SendWelcomeEmail from '../../app/Jobs/SendWelcomeEmail'
import welcome from '../../app/Listeners/Accounts/SendWelcome'
import PoolNamespace from '../../app/Models/PoolNamespace'
import Project from '../../app/Models/Project'
import type { NamespaceRow } from '../../app/Support/rows'
import { announceExpiringKeys } from '../../app/Support/keyExpiry'
import { createCollection, upsertDocuments } from '../../app/Support/zigSearchPool'
import type { Person } from '../fixtures/accounts'
import { owner, person, TeamMember } from '../fixtures/accounts'

async function projectOf(user: Person, teamId: number) {
  expect((await actingAs(user).post('/api/projects', { name: 'Shop' })).status).toBe(201)
  return (await Project.where('team_id', teamId).first())!
}

/** Do a queued job now. */
const run = (job: { handle?: unknown }, payload: unknown): Promise<unknown> => (job.handle as (payload: unknown) => Promise<unknown>)(payload)

/** The mails SearchHQ sends of its own accord: what queues them, who gets them and what they say. */
describe('mail', () => {
  beforeAll(() => refreshDatabase(), 60_000)
  beforeEach(() => mailFake())
  afterAll(() => {
    restoreMail()
    restoreQueue()
  })

  describe('keys about to expire', () => {
    const DAY = 24 * 60 * 60 * 1000

    it('is queued once at 14 days and once at 3, and again for a new date', async () => {
      const { user, teamId } = await owner('Expiring')
      const project = await projectOf(user, teamId)
      const made = async (name: string, days: number | null) => {
        const res = await actingAs(user).post(`/api/projects/${project.uuid}/keys`, { name, type: 'search', ...(days ? { expires_at: new Date(Date.now() + days * DAY).toISOString() } : {}) })
        expect(res.status).toBe(201)
        return Number((await db.selectFrom('api_keys').select(['id']).where('name', '=', name).executeTakeFirst() as { id: number }).id)
      }
      const website = await made('Website', 30)
      await made('Forever', null)
      // Made for less time than the first step: nobody forgot about it.
      const trial = await made('Trial', 10)
      const at = (days: number) => new Date(Date.now() + days * DAY)
      const queue = queueFake()
      try {
        const told = async (days: number) => {
          const before = queue.dispatched('SendKeyExpiryNotice').length
          await announceExpiringKeys(at(days))
          return queue.dispatched('SendKeyExpiryNotice').slice(before).flatMap(({ data }) => data.keyIds as number[])
        }
        expect(await told(1)).toEqual([])
        expect(await told(8)).toEqual([trial])
        expect(await told(17)).toEqual([website])
        expect(await told(20)).toEqual([])
        expect(await told(28)).toEqual([website])
        expect(await told(29)).toEqual([])
        await db.updateTable('api_keys').set({ expires_at: at(40).toISOString() } as never).where('id', '=', website).execute()
        expect(await told(29)).toEqual([website])
      }
      finally {
        restoreQueue()
      }
    })

    it('tells those who manage keys, unless the key was dealt with', async () => {
      const { user, teamId } = await owner('Expiry Mail')
      const viewer = await person('Expiry Viewer')
      await TeamMember.create({ team_id: teamId, user_id: viewer.id, role: 'viewer', status: 'active' })
      const project = await projectOf(user, teamId)
      const res = await actingAs(user).post(`/api/projects/${project.uuid}/keys`, { name: 'Checkout', type: 'search', expires_at: new Date(Date.now() + 2 * DAY).toISOString() })
      const { data } = await res.json<{ data: any }>()
      const { id } = await db.selectFrom('api_keys').select(['id']).where('name', '=', 'Checkout').executeTakeFirst() as { id: number }
      const payload = { projectId: Number(project.id), keyIds: [Number(id)] }

      await run(SendKeyExpiryNotice, payload)
      expect(sentEmails().map(mail => mail.to)).toEqual([user.email])
      expect(lastEmail()!.subject).toContain('Checkout expires soon')
      expect(lastEmail()!.html).toContain('/dashboard/keys?project=')

      expect((await actingAs(user).post(`/api/projects/${project.uuid}/keys/${data.id}/revoke`)).status).toBe(200)
      await run(SendKeyExpiryNotice, payload)
      expect(sentEmails()).toHaveLength(1)
    })
  })

  describe('welcome', () => {
    it('is queued once for a new account, never sent during sign-up', async () => {
      const queue = queueFake()
      try {
        await welcome.handle({ id: 1, name: 'Ada Lovelace', email: 'ada@example.test', to: 'ada@example.test' } as never)
        queue.assertDispatchedTimes('SendWelcomeEmail', 1)
        queue.assertDispatched('SendWelcomeEmail', queued => queued.data.email === 'ada@example.test')
        expect(sentEmails()).toHaveLength(0)
      }
      finally {
        restoreQueue()
      }
    })

    it('greets by first name', async () => {
      await run(SendWelcomeEmail, { email: 'ada@example.test', name: 'Ada Lovelace' })
      expect(sentEmails()).toHaveLength(1)
      expect(lastEmail()).toMatchObject({ to: 'ada@example.test', subject: 'Welcome to SearchHQ!' })
      expect(lastEmail()!.html).toContain('Ada')
      expect(lastEmail()!.html).toContain('/docs/quickstart"')
      expect(lastEmail()!.text).toContain('Verify your address')
      expect(`${lastEmail()!.html}${lastEmail()!.text}`).not.toMatch(/[\u2013\u2014]|\{\{|undefined/)
    })

    it('prints no link somebody typed as their name', async () => {
      await run(SendWelcomeEmail, { email: 'victim@example.test', name: 'https://evil.example/claim' })
      expect(`${lastEmail()!.html}${lastEmail()!.text}`).not.toContain('evil.example')
    })
  })

  describe('usage notice', () => {
    it('goes to the people who manage billing, says how much is used and links to Billing', async () => {
      const { user, teamId } = await owner('Usage')
      const viewer = await person('viewer Usage')
      await TeamMember.create({ team_id: teamId, user_id: viewer.id, role: 'viewer', status: 'active' })
      const queue = queueFake()
      try {
        await recordServedSearches(teamId, getTierSpec('free').includedSearches * 0.9)
        queue.assertDispatchedTimes('SendUsageNotice', 1)
      }
      finally {
        restoreQueue()
      }
      await run(SendUsageNotice, { teamId, percent: 80 })
      expect(sentEmails().map(mail => mail.to)).toEqual([user.email])
      // The percentage is where the team stands now, not the step that queued it.
      expect(lastEmail()!.subject).toBe('Usage Co: 90% of your limit is used')
      expect(lastEmail()!.html).toContain('/dashboard/billing')
    })

    it('is not sent once there is nothing to warn about', async () => {
      const { teamId } = await owner('Upgraded')
      await ensureTeamBilling(teamId)
      await db.updateTable('team_billings').set({ plan_tier: 'growth', monthly_searches: 100 } as never).where('team_id', '=', teamId).execute()
      await run(SendUsageNotice, { teamId, percent: 80 })
      await run(SendUsageNotice, { teamId: 999_999, percent: 80 })
      expect(sentEmails()).toHaveLength(0)
    })
  })

  describe('document notice', () => {
    it('is queued at 80% and at 100%, and again once documents were deleted in between', async () => {
      const { user, teamId } = await owner('Filling')
      const project = await projectOf(user, teamId)
      const namespace = async () => (await PoolNamespace.where('project_id', Number(project.id)).first())! as NamespaceRow
      const { maxDocuments } = getTierSpec('free')
      const queue = queueFake()
      try {
        for (const [share, queued] of [[0.5, 0], [0.8, 1], [0.95, 1], [1, 2], [1, 2], [0.75, 2], [0.5, 2], [0.85, 3]] as const) {
          await noticeDocuments(await namespace(), maxDocuments * share)
          queue.assertDispatchedTimes('SendDocumentNotice', queued)
        }
      }
      finally {
        restoreQueue()
      }
    })

    it('says how full the project is when it is sent, and nothing once it has room', async () => {
      const { user, teamId } = await owner('Full')
      const project = await projectOf(user, teamId)
      await createCollection(project, { name: 'shoes', fields: ['title'] })
      await upsertDocuments(project, 'shoes', [{ id: '1', title: 'Boot' }, { id: '2', title: 'Clog' }])
      const limit = (maxDocuments: number) => db.updateTable('pool_namespaces').set({ max_documents: maxDocuments } as never).where('project_id', '=', Number(project.id)).execute()

      await limit(10)
      await run(SendDocumentNotice, { projectId: Number(project.id) })
      await run(SendDocumentNotice, { projectId: 999_999 })
      expect(sentEmails()).toHaveLength(0)

      await limit(2)
      await run(SendDocumentNotice, { projectId: Number(project.id) })
      expect(lastEmail()).toMatchObject({ to: user.email, subject: 'Full Co: Shop has reached its document limit' })
      expect(lastEmail()!.text).toContain('Shop holds 2 of the 2 documents')
    })
  })
})
