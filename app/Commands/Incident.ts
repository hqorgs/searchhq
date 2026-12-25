// What the public status page says about an outage, written by an operator on
// the production host (README.md, "Status page").
import process from 'node:process'
import { defineCommand, log } from '@stacksjs/cli'
import { ensureDatabaseConfigLoaded } from '@stacksjs/database/utils'
import { ExitCode } from '@stacksjs/types'
import { INCIDENT_SERVICES, INCIDENT_STATUSES, openIncident, publicIncidents, updateIncident } from '../Support/incidents'

async function report(work: () => Promise<string | string[]>): Promise<void> {
  try {
    await ensureDatabaseConfigLoaded()
    for (const line of [await work()].flat())
      log.info(line)
    process.exitCode = ExitCode.Success
  }
  catch (error) {
    log.error(error instanceof Error ? error.message : String(error))
    process.exitCode = ExitCode.FatalError
  }
}

export default defineCommand((cli) => {
  cli
    .command('incident:open <title>', 'Open an incident on the public status page')
    .option('--message <text>', 'What people notice, and what is being done')
    .option('--service <name>', `One of: ${Object.keys(INCIDENT_SERVICES).join(', ')}`, { default: 'all' })
    .option('--status <status>', `One of: ${INCIDENT_STATUSES.join(', ')}`, { default: 'investigating' })
    .action((title: string, options: { message?: string, service?: string, status?: string }) => report(async () =>
      `Opened ${await openIncident({ title, message: options.message ?? '', service: options.service, status: options.status })}. It shows on /status within a minute.`))

  cli
    .command('incident:update <message>', 'Add a message to the open incident, or resolve it')
    .option('--status <status>', `One of: ${INCIDENT_STATUSES.join(', ')}`, { default: 'monitoring' })
    .option('--id <id>', 'Which incident, when more than one is open')
    .action((message: string, options: { status?: string, id?: string }) => report(async () =>
      `Updated ${await updateIncident({ id: options.id, status: options.status ?? 'monitoring', message })}.`))

  cli
    .command('incident:list', 'List the incidents of the last 90 days')
    .action(() => report(async () => {
      const incidents = await publicIncidents()
      return incidents.length
        ? incidents.map(incident => `${incident.id}  ${incident.resolved_at ? 'resolved' : incident.updates[0]?.status ?? 'open'}  ${incident.started_at}  ${incident.title}`)
        : 'No incidents in the last 90 days.'
    }))
})
