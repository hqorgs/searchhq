import { log } from '@stacksjs/logging'
import PoolNamespace from '../Models/PoolNamespace'
import { namespaceSearchCount } from '../Support/zigSearchPool'
import { recordServedSearches } from './billing'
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
 * Bill every provisioned namespace's searches since the last sync. The
 * counter is claimed with a conditional UPDATE on the value this run read, so
 * two syncs at once bill each search once. A counter that went down means the
 * engine restarted: everything it counted since then is new.
 */
export async function syncPoolUsage(): Promise<UsageSyncResult> {
  const result: UsageSyncResult = { namespaces: 0, billedSearches: 0, failed: 0 }
  const namespaces = await PoolNamespace.where('status', 'provisioned').get()

  for (const ns of namespaces) {
    try {
      const current = await namespaceSearchCount(String(ns.namespace))
      if (current === null)
        continue
      result.namespaces++

      const seen = Number(ns.engineSearchesSeen ?? 0)
      const delta = current >= seen ? current - seen : current
      if (delta === 0)
        continue
      const pending = Number(ns.pendingAppSearches ?? 0)
      const alreadyBilled = Math.min(pending, delta)

      const claimed = run(
        'UPDATE pool_namespaces SET engine_searches_seen = ?, pending_app_searches = pending_app_searches - ? WHERE id = ? AND engine_searches_seen = ? RETURNING id',
        [current, alreadyBilled, ns.id, seen],
      )
      if (!claimed.length)
        continue

      const served = delta - alreadyBilled
      if (served > 0) {
        await recordServedSearches(Number(ns.team_id), served)
        result.billedSearches += served
      }
    }
    catch (error) {
      result.failed++
      log.error(`[usage-sync] could not sync namespace ${String(ns.namespace)}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  return result
}
