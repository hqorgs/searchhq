import { parseSqlDateTime } from '@stacksjs/database'

/**
 * A stored time as ISO 8601 in UTC, or null when there is none. The database
 * keeps UTC without saying so (`2026-12-01T09:30:00.000`, or a Date from
 * Postgres), and `new Date()` reads that as the machine's own time: every
 * stored time goes through here before it leaves the API.
 */
export function isoTime(value: unknown): string | null {
  return parseSqlDateTime(value)?.toISOString() ?? null
}
