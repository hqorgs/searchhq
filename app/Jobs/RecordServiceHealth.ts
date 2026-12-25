import { log } from '@stacksjs/logging'
import { Job } from '@stacksjs/queue'
import { recordSearchOutage } from '../Support/incidents'
import { checkServices, recordChecks, searchWorks } from '../Support/serviceHealth'
import { resendOpsAlerts } from '../Support/opsAlerts'
import { pruneFailedJobs, reportCache, watch, watchFailedJobs, watchOffsiteBackup, watchPoolBackup, watchPoolDisk, watchRestoreDrill } from '../Support/watch'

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
    // `watch` counts in the cache, so nothing after this works without it.
    if (!await reportCache(checks.cache === 'ok'))
      return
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
    // Before there is an engine, no search can be down.
    if (checks.search !== 'not_configured')
      await recordSearchOutage(searchWorks(checks.search))
    await watchPoolDisk()
    await watchPoolBackup()
    await watchOffsiteBackup()
    await watchRestoreDrill()
    await watchFailedJobs()
    await resendOpsAlerts()
    pruneFailedJobs()
  },
})
