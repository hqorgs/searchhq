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

/** Runs one statement of an open transaction, as `run` does outside of one. */
export type Query = (text: string, params?: unknown[]) => Array<Record<string, unknown>>

/**
 * Run `work` as one transaction. SQLite takes its write lock at the start, so
 * what `work` reads is still true when it writes; on Postgres, end the
 * SELECT with `forUpdate()`.
 */
export async function atomically<T>(work: (query: Query) => T): Promise<T> {
  const options = getDatabaseDialect() === 'postgres' ? {} : { sqliteMode: 'immediate' }
  return await db.transaction(tx => work((text, params = []) => tx.unsafe(sql(text), params).execute() as unknown as Array<Record<string, unknown>>), options as never) as T
}

/** Ends a SELECT inside `atomically` whose rows must not change until it is done. */
export function forUpdate(): string {
  return getDatabaseDialect() === 'postgres' ? ' FOR UPDATE' : ''
}

export function sqlNow(date = new Date()): string {
  return date.toISOString().slice(0, 19).replace('T', ' ')
}

