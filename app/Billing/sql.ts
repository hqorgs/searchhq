import { db, getDatabaseDialect } from '@stacksjs/database'

/**
 * Raw SQL for the counters that have to change in one statement. Written with
 * `?` and numbered here for Postgres, which reads `?` as an operator.
 */
export function sql(text: string): string {
  if (getDatabaseDialect() !== 'postgres')
    return text
  let n = 0
  return text.replace(/\?/g, () => `$${++n}`)
}

export function run(text: string, params: unknown[] = []): Array<Record<string, unknown>> {
  return db.unsafe(sql(text), params).execute() as unknown as Array<Record<string, unknown>>
}

export function sqlNow(date = new Date()): string {
  return date.toISOString().slice(0, 19).replace('T', ' ')
}

