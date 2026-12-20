import { describe, expect, it } from 'bun:test'
import { join } from 'node:path'
import { checkMigrationCorpus, modelTables } from '../../app/Support/migration-corpus'

/**
 * Every database SearchHQ runs on has migrations that build every model's
 * table. Production is Postgres (config/cloud.ts); with no Postgres corpus,
 * `buddy migrate` applied nothing there and still succeeded.
 */
const root = join(import.meta.dir, '../..')

describe('migration corpus', () => {
  it('reads each model table, following re-exported framework models', () => {
    const tables = modelTables(root)
    for (const table of ['users', 'errors', 'activities', 'hq_connect_codes', 'teams', 'projects', 'team_billings', 'subscriptions'])
      expect(tables, table).toContain(table)
  })

  for (const dialect of ['postgres', 'sqlite'] as const) {
    it(`gives ${dialect} its own runnable migrations covering every model table`, () => {
      const corpus = checkMigrationCorpus(dialect, root)
      expect(corpus.problems).toEqual([])
      expect(corpus.files.length).toBeGreaterThan(0)
    })
  }

  it('keeps Postgres apart from the SQLite corpus', () => {
    expect(checkMigrationCorpus('postgres', root).dir).toBe(join(root, 'database/migrations/postgres'))
    expect(checkMigrationCorpus('sqlite', root).dir).toBe(join(root, 'database/migrations'))
  })

  it('reports an empty corpus as a problem rather than nothing to do', () => {
    const corpus = checkMigrationCorpus('mysql', root)
    expect(corpus.files).toEqual([])
    expect(corpus.problems.join(' ')).toContain('would apply nothing')
  })
})
