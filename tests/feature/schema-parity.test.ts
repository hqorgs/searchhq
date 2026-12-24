import { beforeAll, describe, expect, it } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { frameworkManagedColumns, getDatabaseDialect } from '@stacksjs/database'
import { refreshDatabase } from '@stacksjs/testing/database'
import { run } from '../../app/Billing/sql'
import { modelTables } from '../../app/Support/migration-corpus'

/**
 * The tests run on SQLite and production on Postgres, each from its own
 * migrations. A column in one and not the other passes here and fails there,
 * so compare what both corpora leave behind, column by column.
 */
const DIR = join(import.meta.dir, '../../database/migrations/postgres')

// SQLite's `users` came from an older schema dump that let these be empty, and
// making a column required there means rebuilding the table. Sign-up requires
// all three on both (the framework's User model).
const KNOWN = new Set(['users.name', 'users.email', 'users.password'].map(column => `${column} is required only on Postgres`))

type Columns = Map<string, { required: boolean }>

/** The columns the Postgres migrations leave each table with. */
function postgresTables(): Map<string, Columns> {
  const tables = new Map<string, Columns>()
  for (const file of readdirSync(DIR).filter(name => name.endsWith('.sql')).sort()) {
    const text = readFileSync(join(DIR, file), 'utf8').replace(/--.*$/gm, '')
    for (const [, table, body] of text.matchAll(/CREATE TABLE (?:IF NOT EXISTS )?"(\w+)" \(([\s\S]*?)\n\);/g)) {
      const columns: Columns = new Map()
      for (const [, name, type] of body!.matchAll(/^\s*"(\w+)" (.+?),?$/gm))
        columns.set(name!, { required: /not null|primary key/i.test(type!) })
      tables.set(table!, columns)
    }
    for (const [, table, name, type] of text.matchAll(/ALTER TABLE "(\w+)" ADD COLUMN (?:IF NOT EXISTS )?"(\w+)" ([^;]+);/g))
      tables.get(table!)?.set(name!, { required: /not null/i.test(type!) })
    for (const [, table, name] of text.matchAll(/ALTER TABLE "(\w+)" DROP COLUMN (?:IF EXISTS )?"(\w+)"/g))
      tables.get(table!)?.delete(name!)
  }
  return tables
}

describe.skipIf(getDatabaseDialect() !== 'sqlite')('SQLite and Postgres schemas', () => {
  beforeAll(() => refreshDatabase())

  it('have the same columns, required in both or in neither', async () => {
    const postgres = postgresTables()
    // Added on both by `buddy migrate` itself, not by a migration file.
    const managed = await frameworkManagedColumns()
    const differences: string[] = []
    for (const table of modelTables()) {
      const there = postgres.get(table)
      const here = new Map(run(`SELECT name, "notnull", pk FROM pragma_table_info('${table}')`)
        .map(column => [String(column.name), { required: Boolean(column.notnull || column.pk) }]))
      expect(here.size, `${table} on SQLite`).toBeGreaterThan(0)
      expect(there?.size, `${table} on Postgres`).toBeGreaterThan(0)
      for (const name of new Set([...here.keys(), ...there!.keys()])) {
        const [a, b] = [here.get(name), there!.get(name)]
        if (managed.get(table)?.has(name))
          continue
        if (!a || !b)
          differences.push(`${table}.${name} is only on ${a ? 'SQLite' : 'Postgres'}`)
        else if (a.required !== b.required)
          differences.push(`${table}.${name} is required only on ${a.required ? 'SQLite' : 'Postgres'}`)
      }
    }
    expect(differences.filter(difference => !KNOWN.has(difference))).toEqual([])
  })
})
