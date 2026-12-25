import { verifyApiKeyValue } from '@stacksjs/auth'
import { HttpError } from '@stacksjs/error-handling'
import { run } from '../Billing/sql'
import { keyCollections, projectOwner } from './apiKeys'
import { utcDay } from './searchDays'

/**
 * Searches made in the hosted widget (resources/components/elements), told to
 * us by the visitor's browser when the page around it says `analytics`. They
 * are kept as counts a day (app/Models/WidgetSearch.ts).
 *
 * The key in the page is public, so anybody can send anything here: it only
 * reaches the statistics of that key's project, and a day of it has a size.
 */

/** Different texts and opened results a project has room for in a day. Those already there still count. */
export const MOST_ROWS_A_DAY = 2000
const MOST_FOUND = 2_000_000_000
const TOP = 10

/** Text as it is stored: one line, at most 200 characters, nothing a database refuses. */
function line(raw: unknown): string {
  const text = String(raw ?? '').toWellFormed().replace(/[\p{Cc}\p{Zl}\p{Zp}\s]+/gu, ' ').trim()
  return [...text].slice(0, 200).join('').trim()
}

/** An email address says who somebody is, so it is never kept. */
const saysWho = (term: string): boolean => /\S@\S/.test(term)

const mayRead = (patterns: string[], collection: string): boolean =>
  !patterns.length || patterns.some(pattern => pattern.endsWith('*') ? collection.startsWith(pattern.slice(0, -1)) : pattern === collection)

export interface WidgetReport {
  key?: unknown
  collection?: unknown
  query?: unknown
  /** How many documents the search found. Left out when only an opened result is told. */
  found?: unknown
  /** The result that was opened. */
  opened?: { id?: unknown, title?: unknown } | null
}

/** Count one search, one opened result, or both. */
export async function recordWidgetSearch(report: WidgetReport, origin: string | null, now = new Date()): Promise<void> {
  const collection = typeof report.collection === 'string' && /^[\w-]{1,64}$/.test(report.collection) ? report.collection : ''
  const term = typeof report.query === 'string' ? line(report.query).toLowerCase() : ''
  const document = report.opened && typeof report.opened === 'object' ? line(report.opened.id) : ''
  const found = report.found === undefined ? null : Number(report.found)
  if (typeof report.key !== 'string' || !collection || !term || (found === null && !document) || (found !== null && (!Number.isSafeInteger(found) || found < 0)))
    throw new HttpError(422, 'A report has a key, a collection, a query, and the number found or the result opened.')

  const verified = await verifyApiKeyValue(report.key, { scopes: ['search'], origin })
  if (!verified.ok)
    throw new HttpError(verified.status, verified.message)
  if (verified.key.ownerType !== projectOwner(0).type || !mayRead(keyCollections(verified.key), collection))
    throw new HttpError(403, 'This key does not search that collection.')
  if (saysWho(term))
    return

  const [project] = run('SELECT id, team_id FROM projects WHERE CAST(id AS TEXT) = ?', [verified.key.ownerId])
  if (!project)
    return
  const place = [Number(project.id), utcDay(now), collection, term]
  if (found !== null)
    count(place, Number(project.team_id), { document: '', title: '', hits: Math.min(found, MOST_FOUND), misses: found === 0 ? 1 : 0 })
  if (document)
    count(place, Number(project.team_id), { document, title: line(report.opened!.title), hits: 0, misses: 0 })
}

function count(place: unknown[], teamId: number, row: { document: string, title: string, hits: number, misses: number }): void {
  const add = () => run(
    'UPDATE widget_searches SET times = times + 1, hits = ?, misses = misses + ?, title = ? WHERE project_id = ? AND day = ? AND collection = ? AND term = ? AND document = ? RETURNING id',
    [row.hits, row.misses, row.title, ...place, row.document],
  ).length > 0
  if (add())
    return
  if (Number(run('SELECT COUNT(*) AS held FROM widget_searches WHERE project_id = ? AND day = ?', place.slice(0, 2))[0]?.held ?? 0) >= MOST_ROWS_A_DAY)
    return
  const [made] = run(
    `INSERT INTO widget_searches (project_id, day, collection, term, document, title, times, hits, misses, team_id) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
     ON CONFLICT (project_id, day, collection, term, document) DO NOTHING RETURNING id`,
    [...place, row.document, row.title, row.hits, row.misses, teamId],
  )
  // Another visitor searched for the same thing a moment ago.
  if (!made)
    add()
}

/** What the widget's visitors searched for since a day, which results they opened, and what they did not find. */
export function widgetStats(input: { projectId: number, collection?: string, since: string }) {
  const where = `FROM widget_searches WHERE project_id = ? AND day >= ?${input.collection ? ' AND collection = ?' : ''}`
  const params = [input.projectId, input.since, ...(input.collection ? [input.collection] : [])]
  const searches = `SUM(CASE WHEN document = '' THEN times ELSE 0 END)`
  const opened = `SUM(CASE WHEN document <> '' THEN times ELSE 0 END)`
  const [totals] = run(`SELECT ${searches} AS searches, ${opened} AS opened, SUM(misses) AS misses ${where}`, params)

  return {
    searches: Number(totals?.searches ?? 0),
    opened: Number(totals?.opened ?? 0),
    withoutResults: Number(totals?.misses ?? 0),
    topQueries: run(`SELECT term, ${searches} AS searches, ${opened} AS opened, AVG(CASE WHEN document = '' THEN hits END) AS hits ${where} GROUP BY term ORDER BY searches DESC, term LIMIT ${TOP}`, params)
      .map(row => ({ query: String(row.term), count: Number(row.searches), opened: Number(row.opened), avgHits: Number(Number(row.hits ?? 0).toFixed(1)) })),
    noResultQueries: run(`SELECT term, collection, SUM(misses) AS misses ${where} AND misses > 0 GROUP BY term, collection ORDER BY misses DESC, term, collection LIMIT ${TOP}`, params)
      .map(row => ({ query: String(row.term), collection: String(row.collection), count: Number(row.misses) })),
    topResults: run(`SELECT document, collection, MAX(title) AS title, SUM(times) AS opened ${where} AND document <> '' GROUP BY document, collection ORDER BY opened DESC, document, collection LIMIT ${TOP}`, params)
      .map(row => ({ document: String(row.document), title: String(row.title), collection: String(row.collection), opened: Number(row.opened) })),
  }
}
