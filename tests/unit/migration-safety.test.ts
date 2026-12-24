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
const REVIEWED: Record<string, string> = {}

const UNSAFE: Array<{ what: string, pattern: RegExp }> = [
  { what: 'drops a table', pattern: /\bDROP\s+TABLE\b/i },
  { what: 'drops a column', pattern: /\bDROP\s+COLUMN\b/i },
  { what: 'renames something', pattern: /\bRENAME\b/i },
  { what: 'makes a column required', pattern: /\bSET\s+NOT\s+NULL\b/i },
  { what: 'changes a column type', pattern: /\bALTER\s+COLUMN\s+\S+\s+(?:SET\s+DATA\s+)?TYPE\b/i },
  { what: 'adds a required column with no default', pattern: /\bADD\s+COLUMN\b(?![^;]*\bDEFAULT\b)[^;]*\bNOT\s+NULL\b/i },
]

function problems(sql: string): string[] {
  const statements = sql.replace(/--.*$/gm, '')
  return UNSAFE.filter(rule => rule.pattern.test(statements)).map(rule => rule.what)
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
    expect(problems('-- DROP TABLE "a"\nCREATE TABLE "b" ("id" bigserial);')).toEqual([])
  })
})
