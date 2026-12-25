import type { PoolHealth } from './zigSearchPool'
import { cache } from '@stacksjs/cache'
import { db } from '@stacksjs/database'
import { run } from '../Billing/sql'
import HealthDay from '../Models/HealthDay'
import { utcDay } from './searchDays'
import { poolHealth } from './zigSearchPool'

const DAY_MS = 86_400_000
const MINUTES_A_DAY = 1440

export type DatabaseHealth = 'ok' | 'unreachable'

export type CacheHealth = 'ok' | 'unreachable'

export interface ServiceChecks { database: DatabaseHealth, search: PoolHealth, cache: CacheHealth }

export const SERVICES = ['database', 'search'] as const
export type Service = typeof SERVICES[number]

async function databaseHealth(): Promise<DatabaseHealth> {
  try {
    await db.selectFrom('teams').select(['id']).limit(1).execute()
    return 'ok'
  }
  catch {
    return 'unreachable'
  }
}

/** Sign-in limits, locks and every scheduled job need the cache. */
async function cacheHealth(): Promise<CacheHealth> {
  try {
    await cache.set('health', 1, 60)
    return Number(await cache.get('health')) === 1 ? 'ok' : 'unreachable'
  }
  catch {
    return 'unreachable'
  }
}

/** Ask the database, the search engine and the cache whether they answer. */
export async function checkServices(): Promise<ServiceChecks> {
  const [database, search, cached] = await Promise.all([databaseHealth(), poolHealth(), cacheHealth()])
  return { database, search, cache: cached }
}

export function searchWorks(search: PoolHealth): boolean {
  return search === 'ok' || search === 'in_memory'
}

const minuteOf = (at: Date): number => at.getUTCHours() * 60 + at.getUTCMinutes()

/**
 * Add a check to its day. A second one in the same minute is left out: jobs
 * that waited for a worker all run at once, and only one of them says anything
 * about that minute. The minutes they were meant for stay unchecked.
 */
export function recordChecks(checks: ServiceChecks, at = new Date()): void {
  const passed: Record<Service, boolean> = { database: checks.database === 'ok', search: searchWorks(checks.search) }
  for (const service of SERVICES) {
    // Before there is an engine, no search can fail.
    if (service === 'search' && checks.search === 'not_configured')
      continue
    run(
      `INSERT INTO health_days (service, day, checks, failed, first_minute, last_minute) VALUES (?, ?, 1, ?, ?, ?)
       ON CONFLICT (service, day) DO UPDATE SET checks = health_days.checks + 1, failed = health_days.failed + excluded.failed, last_minute = excluded.last_minute
       WHERE health_days.last_minute < excluded.last_minute`,
      [service, utcDay(at), passed[service] ? 0 : 1, minuteOf(at), minuteOf(at)],
    )
  }
}

/**
 * When the check made every minute last ran, to the minute, or null before the
 * first: whether the scheduler and the queue worker are doing their work.
 */
export async function lastCheckAt(): Promise<Date | null> {
  const newest = await HealthDay.where('service', 'database').orderBy('day', 'desc').limit(1).first()
  return newest ? new Date(Date.parse(`${String(newest.day)}T00:00:00Z`) + Number(newest.lastMinute) * 60_000) : null
}

export interface HealthDayReport {
  day: string
  passed: number
  failed: number
  /** Minutes without a check: the app, its database or its scheduler was not running. */
  missed: number
}

/**
 * The last `days` UTC days of each service, the oldest first. Days before the
 * first check are left out: nobody knows how they were.
 */
export async function healthHistory(days = 90, now = new Date()): Promise<Record<Service, HealthDayReport[]>> {
  const today = utcDay(now)
  const from = utcDay(new Date(now.getTime() - (days - 1) * DAY_MS))
  const history = {} as Record<Service, HealthDayReport[]>
  for (const service of SERVICES) {
    const [first] = await HealthDay.where('service', service).orderBy('day', 'asc').limit(1).get()
    history[service] = []
    if (!first)
      continue
    const rows = new Map((await HealthDay.where('service', service).where('day', '>=', from).get()).map(row => [String(row.day), row]))
    const began = String(first.day)
    for (let at = Date.parse(began > from ? began : from); utcDay(new Date(at)) <= today; at += DAY_MS) {
      const day = utcDay(new Date(at))
      const row = rows.get(day)
      const checks = Number(row?.checks ?? 0)
      const failed = Number(row?.failed ?? 0)
      // The minute that is running may still get its check.
      const due = (day === today ? minuteOf(now) : MINUTES_A_DAY) - (day === began ? Number(first.firstMinute) : 0)
      history[service].push({ day, passed: checks - failed, failed, missed: Math.max(0, due - checks) })
    }
  }
  return history
}
