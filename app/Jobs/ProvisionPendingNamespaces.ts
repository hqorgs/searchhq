import { log } from '@stacksjs/logging'
import { Job } from '@stacksjs/queue'
import { provisionPendingNamespaces } from '../Support/zigSearchPool'

export default new Job({
  name: 'ProvisionPendingNamespaces',
  description: 'Create, resize or shut the search namespaces the engine is behind on',
  tries: 1,
  timeout: 240,

  async handle() {
    const { provisioned, suspended, failed } = await provisionPendingNamespaces()
    if (provisioned > 0 || suspended > 0 || failed > 0)
      log.info(`[job] ProvisionPendingNamespaces: ${provisioned} provisioned, ${suspended} suspended, ${failed} failed`)
  },
})
