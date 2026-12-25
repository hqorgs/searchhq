import { config } from '@stacksjs/config'
import { db } from '@stacksjs/database'
import { mail, template } from '@stacksjs/email'
import { log } from '@stacksjs/logging'
import { job } from '@stacksjs/queue'
import { run } from './sql'
import type { NamespaceRow } from '../Support/rows'
import { siteUrl } from '../Support/siteUrl'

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
    await job('SendUsageNotice', { teamId, percent, notice: crypto.randomUUID() }).dispatch()
  }
  catch (error) {
    run('UPDATE team_billings SET usage_notice_percent = 0 WHERE id = ? AND usage_notice_percent = ?', [billingId, percent])
    log.error(`[billing] could not queue the ${percent}% usage notice of team ${teamId}: ${error instanceof Error ? error.message : String(error)}`)
  }
}

/** How full a project is, in whole percent; null without a limit. */
export function documentPercent(documents: number, maxDocuments: number): number | null {
  return maxDocuments > 0 ? Math.min(100, Math.floor(documents / maxDocuments * 100)) : null
}

/**
 * Queue the email that says a project is close to its plan's document limit,
 * once for each step. Unlike searches, documents can go away again: below 70%
 * the steps start over. Never throws, so metering does not fail over a notice.
 */
export async function noticeDocuments(ns: NamespaceRow, documents: number): Promise<void> {
  const told = Number(ns.documentNoticePercent ?? 0)
  const percent = documentPercent(documents, Number(ns.maxDocuments)) ?? 0
  if (told > 0 && percent < 70) {
    run('UPDATE pool_namespaces SET document_notice_percent = 0 WHERE id = ?', [ns.id])
    return
  }
  const step = percent >= 100 ? 100 : percent >= 80 ? 80 : 0
  if (step <= told)
    return
  const claimed = run('UPDATE pool_namespaces SET document_notice_percent = ? WHERE id = ? AND document_notice_percent < ? RETURNING id', [step, ns.id, step])
  if (!claimed.length)
    return
  try {
    await job('SendDocumentNotice', { projectId: Number(ns.project_id), notice: crypto.randomUUID() }).dispatch()
  }
  catch (error) {
    run('UPDATE pool_namespaces SET document_notice_percent = ? WHERE id = ? AND document_notice_percent = ?', [told, ns.id, step])
    log.error(`[billing] could not queue the document notice of ${String(ns.namespace)}: ${error instanceof Error ? error.message : String(error)}`)
  }
}

/** Who hears about a team's bill: its billing address if it set one, else everyone who may manage billing. */
export async function billingRecipients(teamId: number, billingEmail?: string | null): Promise<string[]> {
  return billingEmail ? [billingEmail] : await teamPeople(teamId, 'billing.manage')
}

/** The addresses of a team's active members whose role may do `permission`. */
export async function teamPeople(teamId: number, permission: keyof typeof config.searchhq.teamPermissions): Promise<string[]> {
  const roles = config.searchhq.teamPermissions[permission] as readonly string[]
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
  const subject = notice.percent >= 100 ? `${notice.team}: your search limit is reached` : `${notice.team}: ${notice.percent}% of your limit is used`
  await sendNotice(to, subject, notice.percent, notice.message)
}

export async function sendDocumentNotice(to: string[], notice: { team: string, project: string, percent: number, documents: number, maxDocuments: number }): Promise<void> {
  const { team, project, percent } = notice
  const count = (n: number) => n.toLocaleString('en-US')
  const subject = percent >= 100 ? `${team}: ${project} has reached its document limit` : `${team}: ${project} is ${percent}% full`
  const consequence = percent >= 100 ? `New documents are refused until you delete some${config.searchhq.pool.paidTiersEnabled ? ' or move to a larger plan' : ''}.` : 'Past that, new documents are refused.'
  await sendNotice(to, subject, percent, `${project} holds ${count(notice.documents)} of the ${count(notice.maxDocuments)} documents your plan includes for a project. ${consequence} Searches keep working.`)
}

export async function sendWebhookNotice(to: string[], notice: { team: string, host: string }): Promise<void> {
  await deliverNotice(to, {
    subject: `${notice.team}: the audit webhook to ${notice.host} was switched off`,
    level: 'error',
    message: `${notice.host} kept refusing or not answering, so we stopped sending audit entries there. Fix the receiver, then switch the webhook back on. If it is your only webhook, the entries since then are kept and sent when you do.`,
    actionUrl: siteUrl('/dashboard/audit'),
    actionLabel: 'Open the audit log',
    footerNote: 'Sent to the people who manage this team\'s settings.',
  })
}

export async function sendKeyExpiryNotice(to: string[], notice: { team: string, project: string, projectUuid: string, keys: Array<{ name: string, expiresAt: Date }> }): Promise<void> {
  const { team, project, keys } = notice
  const when = (date: Date) => `${date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })} (UTC)`
  const [first] = keys
  await deliverNotice(to, {
    subject: keys.length === 1 ? `${team}: the API key ${first!.name} expires soon` : `${team}: ${keys.length} API keys of ${project} expire soon`,
    level: 'warning',
    message: `${keys.map(key => `${key.name} stops working on ${when(key.expiresAt)}.`).join(' ')} Whatever uses ${keys.length === 1 ? 'it' : 'them'} to reach ${project} is refused from then on. Rotate ${keys.length === 1 ? 'the key' : 'the keys'} before that. The new one lasts as long as the old one did, unless you choose another date.`,
    actionUrl: siteUrl(`/dashboard/keys?project=${notice.projectUuid}`),
    actionLabel: 'Open API keys',
    footerNote: 'Sent to the people who manage this team\'s API keys.',
  })
}

async function sendNotice(to: string[], subject: string, percent: number, message: string): Promise<void> {
  await deliverNotice(to, {
    subject,
    level: percent >= 100 ? 'error' : 'warning',
    message,
    actionUrl: siteUrl('/dashboard/billing'),
    actionLabel: 'Open Billing',
    footerNote: 'Sent to the people who manage billing for this team.',
  })
}

interface Notice { subject: string, level: 'warning' | 'error', message: string, actionUrl: string, actionLabel: string, footerNote: string }

async function deliverNotice(to: string[], { subject, level, message, actionUrl, actionLabel, footerNote }: Notice): Promise<void> {
  const { html, text } = await template('notification', {
    subject,
    variables: {
      subject,
      level,
      headingParts: [{ text: subject }],
      paragraphs: [[{ text: message }]],
      actionUrl,
      actionLabel,
      footerNote,
    },
  })
  const failures: unknown[] = []
  for (const address of to) {
    try {
      await mail.sendOrFail({ to: address, subject, html, text })
    }
    catch (error) {
      failures.push(error)
      log.error(`[notices] a notice could not be sent: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  // Someone heard: trying again would send them a second copy.
  if (failures.length > 0 && failures.length === to.length)
    throw failures[0]
}
