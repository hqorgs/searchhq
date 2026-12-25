import type { OpsAlert } from './opsAlerts'
import { statfsSync, statSync } from 'node:fs'
import { cache } from '@stacksjs/cache'
import { config } from '@stacksjs/config'
import { db, sqlDateTime } from '@stacksjs/database'
import { run } from '../Billing/sql'
import { sendOpsAlert } from './opsAlerts'

/** A restart or a deploy takes a minute or two; what lasts longer is worth waking someone for. */
const FAILING_CHECKS = 3
const REMEMBER_SECONDS = 30 * 86_400
const BACKUP_LATE_MS = 26 * 3_600_000
const RESTORE_LATE_MS = 8 * 86_400_000
const KEEP_FAILED_JOBS_DAYS = 30

interface Watched extends Pick<OpsAlert, 'category' | 'severity' | 'subject' | 'message' | 'details'> {
  /** What is watched: its failed checks in a row are counted under this name. */
  name: string
  ok: boolean
  /** How many failed checks in a row are a failure. */
  after?: number
}

/**
 * Tell the operators once when something has kept failing, and once when it
 * works again. Called by the check made every minute.
 */
export async function watch({ name, ok, after = FAILING_CHECKS, ...alert }: Watched): Promise<void> {
  const key = `watch:${name}`
  const failed = Number(await cache.get<number>(key) ?? 0)
  if (!ok) {
    if (failed >= after)
      return
    // Counted only once somebody was told: the next check tries again.
    if (failed + 1 === after && !(await sendOpsAlert(alert)).delivered)
      return
    await cache.set(key, failed + 1, REMEMBER_SECONDS)
    return
  }
  if (failed === 0)
    return
  await cache.forget(key)
  if (failed >= after)
    await sendOpsAlert({ category: alert.category, severity: 'info', subject: `Over: ${alert.subject}`, message: 'It works again.' })
}

/** Counted here rather than in the cache, which is what is down. */
let cacheFailures = 0

/** `watch` for the cache itself. Says whether it works. */
export async function reportCache(ok: boolean): Promise<boolean> {
  if (ok) {
    cacheFailures = 0
    return true
  }
  if (cacheFailures >= FAILING_CHECKS)
    return false
  const alert = { category: 'jobs', severity: 'critical', subject: 'The cache is down', message: 'Redis does not answer, so no scheduled job runs: searches are not metered and revoked keys can live on. On its host: systemctl status redis' } as const
  if (cacheFailures + 1 < FAILING_CHECKS || (await sendOpsAlert(alert)).delivered)
    cacheFailures++
  return false
}

/** How full the search pool's disk is, 0 to 1, or null when it is not on this host. */
export function poolDiskUse(path = config.searchhq.pool.dataPath): number | null {
  if (!path)
    return null
  try {
    const { blocks, bavail } = statfsSync(path)
    return blocks > 0 ? 1 - bavail / blocks : null
  }
  catch {
    return null
  }
}

/** All customers' indexes share one disk; an engine without room refuses every write. */
export async function watchPoolDisk(use = poolDiskUse()): Promise<void> {
  if (use === null)
    return
  const percent = Math.floor(use * 100)
  for (const [limit, severity] of [[70, 'warning'], [85, 'critical']] as const) {
    await watch({
      name: `pool-disk-${limit}`,
      ok: percent < limit,
      category: 'pool',
      severity,
      subject: `The search disk is over ${limit}% full`,
      message: `${percent}% of the shared pool's disk is used. Full, it refuses every customer's writes. README.md, "Search pool", says how to grow it.`,
    })
  }
}

/** The nightly copy of the search data touches a file once it has been checked. */
export async function watchPoolBackup(stamp = config.searchhq.pool.backupStamp, now = Date.now()): Promise<void> {
  await watchStamp('pool-backup', 'The search data has no recent backup', stamp, now)
}

/** The same for the copies outside the machine, of the database and the search data. */
export async function watchOffsiteBackup(stamp = config.searchhq.pool.offsiteStamp, now = Date.now()): Promise<void> {
  await watchStamp('offsite-backup', 'No recent backup has left the server', stamp, now)
}

/** And for the weekly restore of the database's copy: a backup nobody can restore is none. */
export async function watchRestoreDrill(stamp = config.searchhq.pool.restoreStamp, now = Date.now()): Promise<void> {
  await watchStamp('restore-drill', 'The database backup has not been restored as a test for over a week', stamp, now, RESTORE_LATE_MS)
}

async function watchStamp(name: string, subject: string, stamp: string, now: number, lateAfter = BACKUP_LATE_MS): Promise<void> {
  if (!stamp)
    return
  const madeAt = statSync(stamp, { throwIfNoEntry: false })?.mtimeMs ?? 0
  await watch({
    name,
    ok: now - madeAt < lateAfter,
    category: 'backup',
    severity: 'critical',
    subject,
    message: madeAt ? `The last good one is from ${new Date(madeAt).toISOString()}.` : `${stamp} is missing, so it has never succeeded.`,
  })
}

/** Which job a failed one was, for people. Its payload may hold personal data, so it is never sent. */
function jobName(payload: string): string {
  try {
    const { jobName, name, job } = JSON.parse(payload) as Record<string, unknown>
    return String(jobName ?? name ?? job ?? 'unknown')
  }
  catch {
    return 'unknown'
  }
}

/** Tell the operators about jobs that ran out of attempts, all since the last look in one message. */
export async function watchFailedJobs(): Promise<void> {
  const key = 'watch:failed-jobs'
  const newest = await db.selectFrom('failed_jobs').select(['id']).orderBy('id', 'desc').limit(1).executeTakeFirst() as { id: number } | undefined
  const last = Number(newest?.id ?? 0)
  const seen = await cache.get<number>(key)
  if (seen !== undefined && seen !== null && last > Number(seen)) {
    const rows = await db.selectFrom('failed_jobs').select(['payload', 'queue']).where('id', '>', Number(seen)).orderBy('id', 'asc').limit(50).execute() as Array<{ payload: string, queue: string }>
    const names = [...new Set(rows.map(row => `${jobName(row.payload)} (${row.queue})`))]
    const { delivered } = await sendOpsAlert({
      category: 'jobs',
      severity: 'warning',
      subject: `${rows.length} background ${rows.length === 1 ? 'job' : 'jobs'} failed`,
      message: `They used up their attempts: ${names.join(', ')}. The table failed_jobs has the errors.`,
    })
    if (!delivered)
      return
  }
  await cache.set(key, last, REMEMBER_SECONDS)
}

/** A failed job keeps what it was given, addresses included, so it is not kept for good. */
export function pruneFailedJobs(now = Date.now()): void {
  run('DELETE FROM failed_jobs WHERE failed_at < ?', [sqlDateTime(new Date(now - KEEP_FAILED_JOBS_DAYS * 86_400_000))])
}
