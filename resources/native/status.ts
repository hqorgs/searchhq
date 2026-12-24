import type { Overview } from './account'

/** Minutes and hours are close enough; the time itself is always shown beside a stale number. */
export const REFRESH_MS = 60_000

export type Tone = 'good' | 'caution' | 'alert' | 'secondary'

/**
 * The one line that sums a team up. It never says more than was read: with no
 * answer, or an old one, the state is unknown.
 */
export function headline(overview: Overview | null, error: string): { text: string, tone: Tone } {
  if (error)
    return { text: 'Status unknown', tone: 'secondary' }
  if (!overview)
    return { text: 'Checking...', tone: 'secondary' }
  if (overview.alerts.some(alert => alert.severity === 'critical'))
    return { text: 'Needs attention', tone: 'alert' }
  if (overview.alerts.length > 0)
    return { text: 'Worth a look', tone: 'caution' }
  return { text: 'No open alerts', tone: 'good' }
}

/** When the numbers on screen were read, and what stopped newer ones. */
export function freshness(overview: Overview | null, error: string): string {
  const at = overview ? new Date(overview.checkedAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : ''
  if (error)
    return at ? `${error} These numbers are from ${at}.` : error
  return at ? `Updated at ${at}` : ''
}

export function clusterStatus(status: string): string {
  return status === 'planned' ? 'Planned, not running' : status.charAt(0).toUpperCase() + status.slice(1)
}

export function count(n: number, one: string, many = `${one}s`): string {
  return `${n.toLocaleString()} ${n === 1 ? one : many}`
}
