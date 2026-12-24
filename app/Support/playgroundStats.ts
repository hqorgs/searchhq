import { sqlDateTime } from '@stacksjs/database'
import { run } from '../Billing/sql'

const TOP = 10

const round = (value: number, places: number): number => Number(value.toFixed(places))

/**
 * What a project's playground searches since a moment looked for, found and
 * took. The database does the counting, so the numbers cover every search
 * however many there were.
 */
export function playgroundStats(input: { projectId: number, collection?: string, since: Date }) {
  const where = `FROM search_query_logs WHERE project_id = ? AND created_at >= ?${input.collection ? ' AND collection = ?' : ''}`
  const params = [input.projectId, sqlDateTime(input.since), ...(input.collection ? [input.collection] : [])]
  // A search for nothing lists everything, which the engines write as `*`.
  const text = `COALESCE(NULLIF(TRIM(query), ''), '*')`

  const totals = run(`SELECT COUNT(*) AS searches, SUM(CASE WHEN hit_count = 0 THEN 1 ELSE 0 END) AS empty, AVG(latency_ms) AS latency ${where}`, params)[0]
  const totalSearches = Number(totals?.searches ?? 0)
  const zeroResultCount = Number(totals?.empty ?? 0)

  const percentile = (p: number): number => {
    if (totalSearches === 0)
      return 0
    const rank = Math.max(1, Math.ceil((p / 100) * totalSearches))
    return Number(run(`SELECT latency_ms ${where} ORDER BY latency_ms LIMIT 1 OFFSET ${rank - 1}`, params)[0]?.latency_ms ?? 0)
  }

  const modes: Record<string, number> = { lexical: 0, vector: 0, hybrid: 0 }
  for (const row of run(`SELECT mode, COUNT(*) AS searches ${where} GROUP BY mode`, params))
    modes[String(row.mode)] = Number(row.searches)

  return {
    summary: {
      totalSearches,
      zeroResultCount,
      zeroResultRate: totalSearches > 0 ? round((zeroResultCount / totalSearches) * 100, 1) : 0,
      p50LatencyMs: percentile(50),
      p95LatencyMs: percentile(95),
      p99LatencyMs: percentile(99),
      avgLatencyMs: round(Number(totals?.latency ?? 0), 2),
    },
    modes,
    topQueries: run(`SELECT ${text} AS term, COUNT(*) AS searches, AVG(hit_count) AS hits, AVG(latency_ms) AS latency ${where} GROUP BY ${text} ORDER BY searches DESC, term LIMIT ${TOP}`, params)
      .map(row => ({ query: String(row.term), count: Number(row.searches), avgHits: round(Number(row.hits), 1), avgLatencyMs: round(Number(row.latency), 2) })),
    // By collection, because the rule that would answer one belongs to a collection.
    noResultQueries: run(`SELECT ${text} AS term, collection, COUNT(*) AS searches ${where} AND hit_count = 0 GROUP BY ${text}, collection ORDER BY searches DESC, term, collection LIMIT ${TOP}`, params)
      .map(row => ({ query: String(row.term), collection: String(row.collection), count: Number(row.searches) })),
  }
}
