import { cache } from '@stacksjs/cache'
import { config } from '@stacksjs/config'
import { mail } from '@stacksjs/email'
import { log } from '@stacksjs/logging'
import { sendAlert } from '@stacksjs/notifications'

export type AlertSeverity = 'info' | 'warning' | 'critical'

export interface OpsAlert {
  id: string
  to: string
  severity: AlertSeverity
  category: 'cluster' | 'billing' | 'backup' | 'security' | 'pool' | 'jobs'
  subject: string
  message: string
  teamId?: number
  details?: Record<string, unknown>
  createdAt: string
  /** Whether it reached the mail driver or the Discord channel. */
  delivered: boolean
}

const recentAlerts: OpsAlert[] = []
const MAX_RECENT_ALERTS = 100

function alertText(alert: OpsAlert): string {
  const lines = [
    alert.message,
    '',
    `Severity: ${alert.severity}`,
    `Category: ${alert.category}`,
  ]
  if (alert.teamId !== undefined)
    lines.push(`Team: ${alert.teamId}`)
  if (alert.details)
    lines.push('', JSON.stringify(alert.details, null, 2))
  lines.push('', `Alert ${alert.id}, ${alert.createdAt}`)
  return lines.join('\n')
}

/**
 * Email an operational alert to ops@searchhq.org (config.searchhq.ops.alertEmail),
 * post it to the Discord channel in config/notification.ts, which still works
 * when mail does not, log it, and keep the latest in memory for the tests.
 * Sent directly rather than queued, so an alert about the queue still arrives. A failed
 * send is logged and reported as `delivered: false`, never thrown, so a caller
 * that must retry (the spend cap alert) can.
 */
export async function sendOpsAlert(input: Omit<OpsAlert, 'id' | 'to' | 'createdAt' | 'delivered'>): Promise<OpsAlert> {
  const alert: OpsAlert = {
    id: crypto.randomUUID(),
    to: config.searchhq.ops.alertEmail,
    severity: input.severity,
    category: input.category,
    subject: input.subject,
    message: input.message,
    teamId: input.teamId,
    details: input.details,
    createdAt: new Date().toISOString(),
    delivered: false,
  }

  recentAlerts.unshift(alert)
  if (recentAlerts.length > MAX_RECENT_ALERTS)
    recentAlerts.length = MAX_RECENT_ALERTS

  if (alert.severity === 'critical')
    log.error(`[ops-alert -> ${alert.to}] [${alert.category}] ${alert.subject}: ${alert.message}`)
  else
    log.warn(`[ops-alert -> ${alert.to}] [${alert.category}] ${alert.subject}: ${alert.message}`)

  if (alert.to) {
    try {
      await mail.sendOrFail({
        to: alert.to,
        subject: `[SearchHQ ${alert.severity}] ${alert.subject}`,
        text: alertText(alert),
      })
      alert.delivered = true
    }
    catch (error) {
      log.error(`[ops-alert] could not email ${alert.to}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  const discordWebhookUrl = config.notification.alerts?.discord?.webhookUrl
  if (discordWebhookUrl) {
    const { posted, errors } = await sendAlert({
      title: alert.subject,
      state: alert.severity === 'info' ? 'info' : 'alarm',
      source: alert.category,
      detail: alert.message,
    }, { destinations: { email: [], discordWebhookUrl } })
    alert.delivered ||= posted
    for (const error of errors)
      log.error(`[ops-alert] could not post to Discord: ${error}`)
  }

  return alert
}

const UNSENT = 'ops-alerts:unsent'
const MOST_UNSENT = 20

type AlertInput = Parameters<typeof sendOpsAlert>[0]

/** For what happens once and is not looked at again: an alert nobody got is kept, and tried again every minute. */
export async function sendOpsAlertForSure(input: AlertInput): Promise<void> {
  if ((await sendOpsAlert(input)).delivered)
    return
  const waiting = await cache.get<AlertInput[]>(UNSENT) ?? []
  await cache.set(UNSENT, [...waiting, input].slice(-MOST_UNSENT), 7 * 86_400)
}

/** Send what `sendOpsAlertForSure` kept. The first that fails ends it: the next would fail the same way. */
export async function resendOpsAlerts(): Promise<void> {
  const waiting = await cache.get<AlertInput[]>(UNSENT) ?? []
  let sent = 0
  while (sent < waiting.length && (await sendOpsAlert(waiting[sent]!)).delivered)
    sent++
  if (sent === 0)
    return
  if (sent === waiting.length)
    await cache.forget(UNSENT)
  else
    await cache.set(UNSENT, waiting.slice(sent), 7 * 86_400)
}

/**
 * Recent alerts, all of them for operators, or one team's own. Platform alerts
 * (a failed backup drill) carry no team and are never shown to a customer.
 */
export function listRecentOpsAlerts(teamId?: number): OpsAlert[] {
  if (teamId === undefined)
    return [...recentAlerts]
  return recentAlerts.filter(a => a.teamId === teamId)
}

export function clearOpsAlerts(): void {
  recentAlerts.length = 0
}
