import { Job } from '@stacksjs/queue'
import { sendTeamEvent } from '../Audit/webhooks'
import { dedicatedCentsSoFar, ensureTeamBilling, usageLimit } from '../Billing/billing'
import { billingRecipients, sendUsageNotice } from '../Billing/notices'
import Team from '../Models/Team'

export default new Job({
  name: 'SendUsageNotice',
  description: 'Tell the people who manage billing that their team is close to its limit, or has reached it',
  queue: 'emails',
  // Over a day: the notice is sent once, so an outage of the mail service must not lose it.
  tries: 7,
  backoff: [60, 600, 3600, 4 * 3600, 8 * 3600, 12 * 3600],
  timeout: 60,

  async handle(payload: { teamId: number, percent: number, notice?: string }) {
    const team = await Team.find(payload.teamId)
    if (!team)
      return
    const billing = await ensureTeamBilling(payload.teamId)
    const limit = usageLimit(billing, await dedicatedCentsSoFar(payload.teamId, billing))
    // Raised, upgraded or rolled over since: there is nothing to warn about.
    if (!limit || limit.percent < 80)
      return
    // Before the emails and once: a mail service that is down has this job run again.
    if (payload.notice) {
      await sendTeamEvent(payload.teamId, 'usage.limit', {
        percent: limit.percent,
        limit: limit.by === 'cap' ? 'spend_cap' : 'searches',
        reached: limit.reached,
        message: limit.message,
        searches: Number(billing.monthlySearches ?? 0),
        period_end: String(billing.periodEnd),
      }, payload.notice)
    }
    const to = await billingRecipients(payload.teamId, billing.billingEmail as string | null)
    await sendUsageNotice(to, { team: String(team.name), percent: limit.percent, message: limit.message })
  },
})
