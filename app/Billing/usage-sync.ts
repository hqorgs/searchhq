import { config } from '@stacksjs/config'
import { parseSqlDateTime } from '@stacksjs/database'
import { log } from '@stacksjs/logging'
import type { NamespaceCounters } from '../Support/zigSearchPool'
import type { NamespaceRow } from '../Support/rows'
import PoolNamespace from '../Models/PoolNamespace'
import { purgeAgain } from '../Support/erase'
import { sendOpsAlert, sendOpsAlertForSure } from '../Support/opsAlerts'
import { addSearches } from '../Support/searchDays'
import { engineStartedAt, forgetEngineNamespace, namespaceCounters } from '../Support/zigSearchPool'
import { recordServedSearches } from './billing'
import { noticeDocuments } from './notices'
import { run } from './sql'

/**
 * Searches reach the engine two ways: through the dashboard playground, which
 * bills each one before it runs (recordSearchUsage), and straight from
 * customers' apps to the pool, which the app never sees. The engine counts
 * both per namespace. This sync reads that counter, takes off the playground
 * searches already billed, and bills the rest to the team.
 */

/** A playground search was billed already: the next sync must not bill it again. */
export async function notePlaygroundSearch(projectId: number, count = 1): Promise<void> {
  run('UPDATE pool_namespaces SET pending_app_searches = pending_app_searches + ? WHERE project_id = ?', [count, projectId])
}

export interface UsageSyncResult {
  namespaces: number
  billedSearches: number
  failed: number
}

/**
 * Bill one namespace's searches since the last sync, and say how many. The
 * counter is claimed with a conditional UPDATE on the value this run read, in
 * the transaction that bills them: two syncs at once bill each search once,
 * and an error in between bills it next time instead of never. An engine starts
 * counting from nothing: when it started after the last sync, or the counter
 * went down, everything it counted is new.
 */
export async function syncNamespaceUsage(ns: NamespaceRow, counters: NamespaceCounters, engineStartedAt: Date | null): Promise<number> {
  await noticeDocuments(ns, counters.documents)
  const current = counters.searches
  const seen = Number(ns.engineSearchesSeen ?? 0)
  const lastSync = parseSqlDateTime(ns.meteredAt)
  const restarted = current < seen || Boolean(engineStartedAt && lastSync && engineStartedAt > lastSync)
  const delta = restarted ? current : current - seen
  // Read after the counters were, so it is never before the start of the engine that gave them.
  const meteredAt = new Date().toISOString()
  if (delta === 0) {
    run('UPDATE pool_namespaces SET metered_at = ?, metering_alerted_at = NULL, engine_searches_seen = ? WHERE id = ? AND engine_searches_seen = ?', [meteredAt, current, ns.id, seen])
    return 0
  }
  const alreadyBilled = Math.min(Number(ns.pendingAppSearches ?? 0), delta)
  const served = delta - alreadyBilled
  const { recorded } = await recordServedSearches(Number(ns.team_id), served, (query) => {
    const claimed = query(
      'UPDATE pool_namespaces SET engine_searches_seen = ?, metered_at = ?, metering_alerted_at = NULL, pending_app_searches = pending_app_searches - ? WHERE id = ? AND engine_searches_seen = ? AND COALESCE(metered_at, \'\') = ? RETURNING id',
      [current, meteredAt, alreadyBilled, ns.id, seen, ns.meteredAt ?? ''],
    ).length > 0
    // The project's traffic is every search the engine served, whoever billed it.
    if (claimed)
      addSearches(query, { id: Number(ns.project_id), teamId: Number(ns.team_id) }, delta)
    return claimed
  })
  return recorded ? served : 0
}

/**
 * Tell ops, once an outage, that searches have gone unmetered for a while.
 * The mark is given back when the alert could not be delivered.
 */
async function alertUnmetered(failed: NamespaceRow[]): Promise<void> {
  const staleBefore = Date.now() - config.searchhq.pool.meteringAlertAfterSeconds * 1000
  const stale = failed.filter(ns => !ns.meteringAlertedAt && (parseSqlDateTime(ns.meteredAt ?? ns.created_at)?.getTime() ?? 0) < staleBefore)
  if (!stale.length)
    return
  const alert = await sendOpsAlert({
    severity: 'critical',
    category: 'billing',
    subject: `Searches are not being metered on ${stale.length} ${stale.length === 1 ? 'namespace' : 'namespaces'}`,
    message: 'The usage sync cannot read the search engine, so searches customers make now are not billed and their limits do not apply. They are billed when it can read the counters again, unless the engine restarts first.',
    details: { namespaces: stale.slice(0, 20).map(ns => String(ns.namespace)) },
  })
  if (!alert.delivered)
    return
  for (const ns of stale)
    run('UPDATE pool_namespaces SET metering_alerted_at = ? WHERE id = ?', [alert.createdAt, ns.id])
}

/**
 * Tell ops the engine no longer has namespaces it had, with the documents in
 * them, and have them made again so that their projects work.
 */
async function reportLost(lost: NamespaceRow[]): Promise<void> {
  for (const ns of lost)
    forgetEngineNamespace(String(ns.namespace))
  await sendOpsAlertForSure({
    severity: 'critical',
    category: 'pool',
    subject: `The search engine lost ${lost.length} ${lost.length === 1 ? 'namespace' : 'namespaces'}`,
    message: 'These projects had a namespace on the engine and it no longer knows them, so their documents and API keys are gone from it. Restore the engine\'s data from a backup. They are being made again, empty.',
    details: { namespaces: lost.slice(0, 20).map(ns => String(ns.namespace)) },
  })
}

/** Its start is worked out from whole seconds of uptime, so two readings of one start differ a little. */
const RESTART_MS = 2500

/**
 * Bill every namespace's searches since the last sync. One that was suspended
 * keeps its counter, which may hold searches from just before that.
 */
export async function syncPoolUsage(): Promise<UsageSyncResult> {
  const result: UsageSyncResult = { namespaces: 0, billedSearches: 0, failed: 0 }
  const rows = await PoolNamespace.where('status', '!=', 'pending').get() as NamespaceRow[]
  const failed: NamespaceRow[] = []
  const lost: NamespaceRow[] = []

  let counters: Awaited<ReturnType<typeof namespaceCounters>> | null = null
  let startedAt: Date | null = null
  try {
    const before = await engineStartedAt()
    counters = await namespaceCounters()
    startedAt = await engineStartedAt()
    // It restarted in between: those were the old engine's counters, and billing
    // them as the new one's would bill what is billed already.
    if (before && startedAt && startedAt.getTime() - before.getTime() > RESTART_MS)
      counters = await namespaceCounters()
  }
  catch (error) {
    log.error('[usage-sync] could not read the engine\'s counters', error)
    failed.push(...rows)
  }
  for (const ns of counters ? rows : []) {
    const counted = counters!.get(String(ns.namespace))
    if (!counted) {
      if (ns.status === 'provisioned')
        lost.push(ns)
      continue
    }
    try {
      result.billedSearches += await syncNamespaceUsage(ns, counted, startedAt)
      result.namespaces++
    }
    catch (error) {
      failed.push(ns)
      log.error(`[usage-sync] could not bill the searches of ${String(ns.namespace)}`, error)
    }
  }

  result.failed = failed.length
  await alertUnmetered(failed)
  if (lost.length)
    await reportLost(lost)
  const back = purgeAgain([...counters?.keys() ?? []])
  if (back.length)
    log.warn(`[usage-sync] deleted projects were on the engine again and are being erased: ${back.join(', ')}`)
  return result
}
