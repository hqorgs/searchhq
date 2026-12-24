import { log } from '@stacksjs/logging'
import { Job } from '@stacksjs/queue'
import { checkServices, recordChecks, searchWorks } from '../Support/serviceHealth'

export default new Job({
  name: 'RecordServiceHealth',
  description: 'Check the database and the search engine, for the history on the status page',
  tries: 1,
  timeout: 20,

  async handle() {
    const checks = await checkServices()
    if (!searchWorks(checks.search))
      log.warn(`[job] RecordServiceHealth: search is ${checks.search}`)
    recordChecks(checks)
  },
})
