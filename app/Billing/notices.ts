import { config } from '@stacksjs/config'
import { db } from '@stacksjs/database'
import { mail, template } from '@stacksjs/email'
import { log } from '@stacksjs/logging'
import { job } from '@stacksjs/queue'
import { run } from './sql'

/**
 * Queue the email that says a team has used `percent` of its limit, once a
 * period for each step. The claim is one conditional UPDATE, so concurrent
 * searches send one email, and it is given back when the job cannot be queued.
 * Never throws: a search does not fail over a notice.
 */
export async function announceUsage(teamId: number, billingId: number, percent: number): Promise<void> {
  const claimed = run('UPDATE team_billings SET usage_notice_percent = ? WHERE id = ? AND usage_notice_percent < ? RETURNING id', [percent, billingId, percent])
  if (!claimed.length)
    return
  try {
    await job('SendUsageNotice', { teamId, percent }).dispatch()
  }
  catch (error) {
    run('UPDATE team_billings SET usage_notice_percent = 0 WHERE id = ? AND usage_notice_percent = ?', [billingId, percent])
    log.error(`[billing] could not queue the ${percent}% usage notice of team ${teamId}: ${error instanceof Error ? error.message : String(error)}`)
  }
}

/** Who hears about a team's bill: its billing address if it set one, else everyone who may manage billing. */
export async function billingRecipients(teamId: number, billingEmail?: string | null): Promise<string[]> {
  if (billingEmail)
    return [billingEmail]
  const roles = config.searchhq.teamPermissions['billing.manage'] as readonly string[]
  const rows = await db.selectFrom('team_members')
    .innerJoin('users', 'users.id', '=', 'team_members.user_id')
    .select(['users.email as email', 'team_members.role as role'])
    .where('team_members.team_id', '=', teamId)
    .where('team_members.status', '=', 'active')
    .execute() as Array<{ email: string, role: string | null }>
  return [...new Set(rows.filter(row => roles.includes(String(row.role))).map(row => String(row.email)))]
}

/** Send the notice, saying where the limit stands now rather than when it was queued. */
export async function sendUsageNotice(to: string[], notice: { team: string, percent: number, message: string }): Promise<void> {
  const reached = notice.percent >= 100
  const subject = reached ? `${notice.team}: your search limit is reached` : `${notice.team}: ${notice.percent}% of your limit is used`
  const base = String(config.app.url || 'https://searchhq.org').replace(/\/+$/, '')
  const { html, text } = await template('notification', {
    subject,
    variables: {
      subject,
      level: reached ? 'error' : 'warning',
      headingParts: [{ text: subject }],
      paragraphs: [[{ text: notice.message }]],
      actionUrl: `${/^https?:/.test(base) ? base : `https://${base}`}/dashboard/billing`,
      actionLabel: 'Open Billing',
      footerNote: 'Sent to the people who manage billing for this team.',
    },
  })
  const failures: unknown[] = []
  for (const address of to) {
    try {
      await mail.sendOrFail({ to: address, subject, html, text })
    }
    catch (error) {
      failures.push(error)
      log.error(`[billing] a usage notice could not be sent: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  // Someone heard: trying again would send them a second copy.
  if (failures.length > 0 && failures.length === to.length)
    throw failures[0]
}
