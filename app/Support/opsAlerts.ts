import { config } from '@stacksjs/config'
import { log } from '@stacksjs/logging'

export type AlertSeverity = 'info' | 'warning' | 'critical'

export interface OpsAlert {
  id: string
  to: string
  severity: AlertSeverity
  category: 'cluster' | 'billing' | 'backup' | 'security' | 'pool'
  subject: string
  message: string
  teamId?: number
  details?: Record<string, unknown>
  createdAt: string
}

const recentAlerts: OpsAlert[] = []
const MAX_RECENT_ALERTS = 100

/**
 * Dispatch an operational alert to ops@searchhq.org (config.searchhq.ops.alertEmail).
 * Logs immediately and retains a ring buffer for the native macOS/iOS alerts
 * screen and automated test verification.
 */
export async function sendOpsAlert(input: Omit<OpsAlert, 'id' | 'to' | 'createdAt'>): Promise<OpsAlert> {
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
  }

  recentAlerts.unshift(alert)
  if (recentAlerts.length > MAX_RECENT_ALERTS)
    recentAlerts.length = MAX_RECENT_ALERTS

  if (alert.severity === 'critical')
    log.error(`[ops-alert -> ${alert.to}] [${alert.category}] ${alert.subject}: ${alert.message}`)
  else
    log.warn(`[ops-alert -> ${alert.to}] [${alert.category}] ${alert.subject}: ${alert.message}`)

  return alert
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
