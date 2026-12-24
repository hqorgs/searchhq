import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'bun:test'
import { db } from '@stacksjs/database'
import { lastEmail, mailFake, queueFake, restoreMail, restoreQueue, sentEmails } from '@stacksjs/testing'
import { refreshDatabase } from '@stacksjs/testing/database'
import { ensureTeamBilling, getTierSpec, recordServedSearches } from '../../app/Billing/billing'
import SendUsageNotice from '../../app/Jobs/SendUsageNotice'
import SendWelcomeEmail from '../../app/Jobs/SendWelcomeEmail'
import welcome from '../../app/Listeners/Accounts/SendWelcome'
import { owner, person, TeamMember } from '../fixtures/accounts'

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
})
