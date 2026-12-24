import { log } from '@stacksjs/logging'
import { Job } from '@stacksjs/queue'
import { checkServices, recordChecks, searchWorks } from '../Support/serviceHealth'
import { pruneFailedJobs, watch, watchFailedJobs, watchPoolBackup, watchPoolDisk } from '../Support/watch'

export default new Job({
  name: 'RecordServiceHealth',
  description: 'Check the database and the search engine for the status page, and tell the operators what needs them',
  tries: 1,
  timeout: 50,

  async handle() {
    const checks = await checkServices()
    if (!searchWorks(checks.search))
      log.warn(`[job] RecordServiceHealth: search is ${checks.search}`)
    recordChecks(checks)
    // A database that is down cannot run this job; .github/workflows/uptime.yml
    // looks from outside.
    await watch({
      name: 'search',
      ok: searchWorks(checks.search),
      category: 'pool',
      severity: 'critical',
      subject: 'Search is down',
      message: `The search engine is ${checks.search}. On its host: systemctl status searchhq-pool`,
    })
    await watchPoolDisk()
    await watchPoolBackup()
    await watchFailedJobs()
    pruneFailedJobs()
  },
})
