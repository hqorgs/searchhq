/**
 * Is there a migration corpus for this database, and does it build every
 * table the app's models declare?
 *
 * `buddy migrate` reads `database/migrations/<dialect>/` when that folder
 * exists and the flat `database/migrations/` otherwise, unless the flat one is
 * another dialect's. Ours is SQLite's (it is generated from the local database
 * and carries `PRAGMA`s), so with no `postgres/` folder a Postgres migrate
 * found nothing, applied nothing and reported success. Production ran that way
 * for days with no `users` or `hq_connect_codes` table. This is the check that
 * would have said so: `tests/unit/migration-corpus.test.ts` runs it in CI and
 * `buddy migrate:verify` runs it on the deploy host after migrating.
 *
 * Reads files only; nothing here needs a database.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import process from 'node:process'
import { auditMigrationCorpus } from '@stacksjs/database/migration-dialect'
import { resolveMigrationDirectory } from '@stacksjs/database/migration-path'

export type CorpusDialect = 'sqlite' | 'postgres' | 'mysql'

export interface CorpusCheck {
  dialect: CorpusDialect
  /** The folder `buddy migrate` reads for this dialect. */
  dir: string
  files: string[]
  /** Files the dialect audit says this database cannot run. */
  incompatible: string[]
  /** Tables an app model declares that no migration (or schema dump) creates. */
  missingTables: string[]
  /** Every problem above as a sentence; empty when the corpus is usable. */
  problems: string[]
}

const CREATE_TABLE = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?["`]?(\w+)["`]?/gi
const TABLE_OPTION = /\btable:\s*['"](\w+)['"]/
const FRAMEWORK_REEXPORT = /from\s+['"]@stacksjs\/defaults\/app\/Models\/([\w/]+)['"]/

function frameworkModelSource(root: string, name: string): string | null {
  for (const base of ['node_modules/@stacksjs/defaults/app/Models', 'storage/framework/defaults/app/Models']) {
    const file = join(root, base, `${name}.ts`)
    if (existsSync(file))
      return readFileSync(file, 'utf8')
  }
  return null
}

/**
 * The table of every model in `app/Models`, following a model that
 * re-exports the framework's to the framework's own definition.
 */
export function modelTables(root: string = process.cwd()): string[] {
  const dir = join(root, 'app/Models')
  if (!existsSync(dir))
    return []
  const tables = new Set<string>()
  for (const file of readdirSync(dir).filter(name => name.endsWith('.ts')).sort()) {
    let source = readFileSync(join(dir, file), 'utf8')
    const reexported = FRAMEWORK_REEXPORT.exec(source)?.[1]
    if (reexported && !TABLE_OPTION.test(source))
      source = frameworkModelSource(root, reexported) ?? source
    const table = TABLE_OPTION.exec(source)?.[1]
    if (table)
      tables.add(table)
  }
  return [...tables].sort()
}

function createdTables(sql: string): string[] {
  return [...sql.matchAll(CREATE_TABLE)].flatMap(match => match[1] ? [match[1].toLowerCase()] : [])
}

export function checkMigrationCorpus(dialect: CorpusDialect, root: string = process.cwd()): CorpusCheck {
  const dir = resolveMigrationDirectory(dialect, { cwd: root })
  const files = existsSync(dir) ? readdirSync(dir).filter(name => name.endsWith('.sql')).sort() : []

  const created = new Set<string>()
  for (const file of files)
    createdTables(readFileSync(join(dir, file), 'utf8')).forEach(table => created.add(table))
  // A squashed schema dump stands in for the migrations it replaced.
  const dump = join(root, 'database/schema', `${dialect}-schema.sql`)
  if (existsSync(dump))
    createdTables(readFileSync(dump, 'utf8')).forEach(table => created.add(table))

  const audit = files.length > 0 ? auditMigrationCorpus({ dir, target: dialect }) : null
  const incompatible = [...new Set((audit?.incompatible ?? []).map(marker => marker.file))]
  const missingTables = modelTables(root).filter(table => !created.has(table.toLowerCase()))

  const problems: string[] = []
  if (files.length === 0)
    problems.push(`No ${dialect} migrations in ${dir}: \`buddy migrate\` would apply nothing and still succeed. Run \`./buddy generate:migrations --dialect ${dialect}\` and commit the result.`)
  if (incompatible.length > 0)
    problems.push(`${incompatible.length} migration(s) in ${dir} will not run on ${dialect}: ${incompatible.join(', ')}.`)
  if (files.length > 0 && missingTables.length > 0)
    problems.push(`No ${dialect} migration creates ${missingTables.join(', ')}, which app/Models declares. Run \`./buddy generate:migrations --dialect ${dialect}\`.`)

  return { dialect, dir, files, incompatible, missingTables, problems }
}
