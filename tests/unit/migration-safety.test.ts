import { describe, expect, it } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

/**
 * A failed deploy goes back to the previous release (deploy.yml), and nothing
 * takes a migration back. So a Postgres migration may only add: the release
 * before it must still run on the schema it leaves. Removing or tightening
 * something takes two releases, the first of which stops using it. List the
 * second one here, with the reason it is safe.
 */
const REVIEWED: Record<string, string> = {
  '1797793562212-create-cluster_usage_segments_open_unique-index-in-cluster_usage_segments.sql': 'Shipped in the release that created the table.',
  '1797793562226-create-pool_namespaces_team_idx-index-in-pool_namespaces.sql': 'Built while the table was still empty in production.',
  '1797793562227-create-search_query_logs_created_idx-index-in-search_query_logs.sql': 'Built while the table was still empty in production.',
  '1797793562228-create-search_query_logs_team_idx-index-in-search_query_logs.sql': 'Built while the table was still empty in production.',
}

const UNSAFE: Array<{ what: string, pattern: RegExp }> = [
  { what: 'drops a table', pattern: /\bDROP\s+TABLE\b/i },
  { what: 'drops a column', pattern: /\bDROP\s+COLUMN\b/i },
  { what: 'renames something', pattern: /\bRENAME\b/i },
  { what: 'makes a column required', pattern: /\bSET\s+NOT\s+NULL\b/i },
  { what: 'changes a column type', pattern: /\bALTER\s+COLUMN\s+\S+\s+(?:SET\s+DATA\s+)?TYPE\b/i },
  { what: 'drops a default, an index or a constraint', pattern: /\bDROP\s+(?:DEFAULT|INDEX|CONSTRAINT)\b/i },
  { what: 'deletes rows', pattern: /\b(?:DELETE\s+FROM|TRUNCATE)\b/i },
  { what: 'adds a required column with no default', pattern: /\bADD\s+COLUMN\b(?![^;]*\bDEFAULT\b)[^;]*\bNOT\s+NULL\b/i },
]

function problems(sql: string): string[] {
  const statements = sql.replace(/--.*$/gm, '')
  return [...UNSAFE.filter(rule => rule.pattern.test(statements)).map(rule => rule.what), ...tightened(statements)]
}

/** New rules for a table the previous release already writes to. One made in the same file has no such writer. */
function tightened(sql: string): string[] {
  const made = new Set([...sql.matchAll(/\bCREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?"?(\w+)/gi)].map(match => match[1]))
  const found = (pattern: RegExp, what: string) => [...sql.matchAll(pattern)].some(match => !made.has(match[1]!)) ? [what] : []
  return [
    ...found(/\bCREATE\s+UNIQUE\s+INDEX\b[^;]*?\bON\s+"?(\w+)/gi, 'forbids duplicates in a table in use'),
    // Writes to the table wait until it is built. Fine while the table is small: then list it above.
    ...found(/\bCREATE\s+INDEX\b[^;]*?\bON\s+"?(\w+)/gi, 'builds an index on a table in use'),
    ...found(/\bALTER\s+TABLE\s+(?:IF\s+EXISTS\s+)?(?:ONLY\s+)?"?(\w+)"?[^;]*\bADD\s+CONSTRAINT\b/gi, 'adds a constraint to a table in use'),
  ]
}

describe('postgres migrations', () => {
  it('leave a schema the previous release still runs on', () => {
    const dir = resolve('database/migrations/postgres')
    const found = readdirSync(dir).filter(name => name.endsWith('.sql') && !REVIEWED[name])
      .flatMap(name => problems(readFileSync(join(dir, name), 'utf8')).map(problem => `${name} ${problem}`))
    expect(found).toEqual([])
  })

  it('recognises each unsafe change', () => {
    expect(problems('ALTER TABLE "a" DROP COLUMN "b";')).toEqual(['drops a column'])
    expect(problems('ALTER TABLE "a" ALTER COLUMN "b" TYPE bigint;')).toEqual(['changes a column type'])
    expect(problems('ALTER TABLE "a" ALTER COLUMN "b" SET NOT NULL;')).toEqual(['makes a column required'])
    expect(problems('ALTER TABLE "a" ADD COLUMN "b" text not null;')).toEqual(['adds a required column with no default'])
    expect(problems('ALTER TABLE "a" ADD COLUMN "b" text not null default \'\';')).toEqual([])
    expect(problems('CREATE UNIQUE INDEX "u" ON "a" ("b");')).toEqual(['forbids duplicates in a table in use'])
    expect(problems('CREATE INDEX "i" ON "a" ("b");')).toEqual(['builds an index on a table in use'])
    expect(problems('CREATE TABLE "a" ("b" text); CREATE UNIQUE INDEX "u" ON "a" ("b");')).toEqual([])
    expect(problems('ALTER TABLE "a" ADD CONSTRAINT "c" CHECK (b > 0);')).toEqual(['adds a constraint to a table in use'])
    expect(problems('ALTER TABLE "a" ALTER COLUMN "b" DROP DEFAULT;')).toEqual(['drops a default, an index or a constraint'])
    expect(problems('DELETE FROM "a";')).toEqual(['deletes rows'])
    expect(problems('-- DROP TABLE "a"\nCREATE TABLE "b" ("id" bigserial);')).toEqual([])
  })
})
