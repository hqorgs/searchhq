import { log } from '@stacksjs/logging'
import { Job } from '@stacksjs/queue'
import { syncPoolUsage } from '../Billing/usage-sync'
import { oneAtATime } from '../Support/oneAtATime'

export default new Job({
  name: 'SyncPoolUsage',
  description: 'Bill the searches each shared-pool namespace served since the last sync',
  tries: 1,
  timeout: 240,

  async handle() {
    await oneAtATime('SyncPoolUsage', 600, async () => {
      const result = await syncPoolUsage()
      if (result.billedSearches > 0)
        log.info(`[job] SyncPoolUsage: ${result.billedSearches} searches billed across ${result.namespaces} namespaces`)
      if (result.failed > 0)
        throw new Error(`${result.failed} namespaces could not be metered. The log says why.`)
    })
  },
})
