// `buddy migrate:verify`: run on the deploy host after `buddy migrate`
// (config/cloud.ts), it fails the deploy when this database has no migrations
// to run, or has migrations on disk that the ledger says never ran. `migrate`
// itself succeeds in both cases, which is how production went without its
// tables (app/Support/migration-corpus.ts).
import process from 'node:process'
import { defineCommand, log } from '@stacksjs/cli'
import { auditMigrationLedger } from '@stacksjs/database/migration-ledger'
import { ensureDatabaseConfigLoaded, getDatabaseDialect } from '@stacksjs/database/utils'
import { ExitCode } from '@stacksjs/types'
import { checkMigrationCorpus } from '../Support/migration-corpus'
import type { CorpusDialect } from '../Support/migration-corpus'

export default defineCommand((cli) => {
  cli
    .command('migrate:verify', 'Fail when this database has no migrations to run, or has some not yet applied')
    .action(async () => {
      try {
        await ensureDatabaseConfigLoaded()
        const dialect = getDatabaseDialect() as CorpusDialect
        const corpus = checkMigrationCorpus(dialect)
        const problems = [...corpus.problems]

        if (corpus.files.length > 0) {
          const ledger = await auditMigrationLedger({ dir: corpus.dir })
          if (ledger.supported && ledger.behind)
            problems.push(`Not every ${dialect} migration in ${corpus.dir} is recorded as applied (${ledger.counts.pending} pending, ${ledger.counts.partial} partial). Run \`./buddy migrate\` and check its output.`)
        }

        if (problems.length > 0) {
          for (const problem of problems)
            log.error(problem)
          process.exitCode = ExitCode.FatalError
          return
        }
        log.success(`${corpus.files.length} ${dialect} migration(s) in ${corpus.dir}, all applied, covering every app model's table.`)
        process.exitCode = ExitCode.Success
      }
      catch (error) {
        log.error(error instanceof Error ? error.message : String(error))
        process.exitCode = ExitCode.FatalError
      }
    })
})
