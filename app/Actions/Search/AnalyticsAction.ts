import { Action } from '@stacksjs/actions/runtime'
import { response } from '@stacksjs/router'
import SearchQueryLog from '../../Models/SearchQueryLog'
import { findTeamProject } from '../../Support/projects'
import { searchDays } from '../../Support/searchDays'
import { getNamespaceUsage } from '../../Support/zigSearchPool'

const ANALYTICS_ROW_LIMIT = 5_000

function percentile(sorted: number[], p: number): number {
  if (!sorted.length)
    return 0
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))
  return sorted[idx]!
}

export default new Action({
  name: 'AnalyticsAction',
  description: 'Return daily searches, pool usage, and the queries and latency of playground searches for a project',
  method: 'GET',

  async handle(request) {
    const project = await findTeamProject(request, String(request.getParam('project')))
    const collectionFilter = String(request.get('collection') ?? '').trim()
    let query = SearchQueryLog.where('project_id', Number(project.id))
    if (collectionFilter)
      query = query.where('collection', collectionFilter)
    const rows = await query.orderBy('id', 'desc').limit(ANALYTICS_ROW_LIMIT).get()
    const poolUsage = await getNamespaceUsage(project)
    const days = await searchDays(Number(project.id))

    const latencies = rows.map((r: any) => Number(r.latencyMs ?? 0)).sort((a: number, b: number) => a - b)
    const totalSearches = rows.length
    const zeroResults = rows.filter((r: any) => Number(r.hitCount ?? 0) === 0)
    const avgLatencyMs = totalSearches > 0
      ? Number((latencies.reduce((s: number, v: number) => s + v, 0) / totalSearches).toFixed(2))
      : 0

    const byQuery = new Map<string, { query: string, count: number, totalHits: number, avgLatencyMs: number, latencySum: number }>()
    const byZero = new Map<string, { query: string, count: number }>()
    const modes: Record<string, number> = { lexical: 0, vector: 0, hybrid: 0 }

    for (const row of rows as any[]) {
      const q = String(row.query || '*').trim() || '*'
      const hits = Number(row.hitCount ?? 0)
      const lat = Number(row.latencyMs ?? 0)
      const mode = String(row.mode ?? 'lexical')
      modes[mode] = (modes[mode] ?? 0) + 1

      const cur = byQuery.get(q) ?? { query: q, count: 0, totalHits: 0, avgLatencyMs: 0, latencySum: 0 }
      cur.count++
      cur.totalHits += hits
      cur.latencySum += lat
      cur.avgLatencyMs = Number((cur.latencySum / cur.count).toFixed(2))
      byQuery.set(q, cur)

      if (hits === 0) {
        const z = byZero.get(q) ?? { query: q, count: 0 }
        z.count++
        byZero.set(q, z)
      }
    }

    const topQueries = [...byQuery.values()]
      .sort((a, b) => b.count - a.count)
      .slice(0, 10)
      .map(({ query, count, totalHits, avgLatencyMs: avg }) => ({
        query,
        count,
        avgHits: Number((totalHits / count).toFixed(1)),
        avgLatencyMs: avg,
      }))

    const noResultQueries = [...byZero.values()]
      .sort((a, b) => b.count - a.count)
      .slice(0, 10)

    return response.json({
      data: {
        // Every search the engine served for the project, API and playground.
        traffic: { days, total: days.reduce((sum, day) => sum + day.searches, 0) },
        // The rest is known for playground searches only.
        summary: {
          totalSearches,
          zeroResultCount: zeroResults.length,
          zeroResultRate: totalSearches > 0 ? Number(((zeroResults.length / totalSearches) * 100).toFixed(1)) : 0,
          p50LatencyMs: percentile(latencies, 50),
          p95LatencyMs: percentile(latencies, 95),
          p99LatencyMs: percentile(latencies, 99),
          avgLatencyMs,
          sampled: totalSearches >= ANALYTICS_ROW_LIMIT,
        },
        modes,
        topQueries,
        noResultQueries,
        poolUsage,
      },
    })
  },
})
