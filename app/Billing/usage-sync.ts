import { config } from '@stacksjs/config'
import { parseSqlDateTime } from '@stacksjs/database'
import { log } from '@stacksjs/logging'
import type { NamespaceRow } from '../Support/rows'
import PoolNamespace from '../Models/PoolNamespace'
import { sendOpsAlert } from '../Support/opsAlerts'
import { addSearches } from '../Support/searchDays'
import { namespaceCounters } from '../Support/zigSearchPool'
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
 * and an error in between bills it next time instead of never. A counter that
 * went down means the engine restarted: everything it counted since is new.
 * Null when the engine does not have the namespace.
 */
export async function syncNamespaceUsage(ns: NamespaceRow): Promise<number | null> {
  const counters = await namespaceCounters(String(ns.namespace))
  if (counters === null)
    return null
  await noticeDocuments(ns, counters.documents)
  const current = counters.searches
  run('UPDATE pool_namespaces SET metered_at = ?, metering_alerted_at = NULL WHERE id = ?', [new Date().toISOString(), ns.id])

  const seen = Number(ns.engineSearchesSeen ?? 0)
  const delta = current >= seen ? current - seen : current
  if (delta === 0)
    return 0
  const alreadyBilled = Math.min(Number(ns.pendingAppSearches ?? 0), delta)
  const served = delta - alreadyBilled
  const { recorded } = await recordServedSearches(Number(ns.team_id), served, (query) => {
    const claimed = query(
      'UPDATE pool_namespaces SET engine_searches_seen = ?, pending_app_searches = pending_app_searches - ? WHERE id = ? AND engine_searches_seen = ? RETURNING id',
      [current, alreadyBilled, ns.id, seen],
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

/** Bill every provisioned namespace's searches since the last sync. */
export async function syncPoolUsage(): Promise<UsageSyncResult> {
  const result: UsageSyncResult = { namespaces: 0, billedSearches: 0, failed: 0 }
  const failed: NamespaceRow[] = []

  for (const ns of await PoolNamespace.where('status', 'provisioned').get()) {
    try {
      const billed = await syncNamespaceUsage(ns)
      if (billed === null)
        continue
      result.namespaces++
      result.billedSearches += billed
    }
    catch (error) {
      failed.push(ns)
      log.error(`[usage-sync] could not sync namespace ${String(ns.namespace)}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  result.failed = failed.length
  await alertUnmetered(failed)
  return result
}
