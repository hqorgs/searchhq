import { log } from '@stacksjs/logging'
import { Job } from '@stacksjs/queue'
import { provisionPendingNamespaces } from '../Support/zigSearchPool'

export default new Job({
  name: 'ProvisionPendingNamespaces',
  description: 'Create the search namespaces of projects made while the engine was unavailable',
  tries: 1,
  timeout: 240,

  async handle() {
    const { provisioned, failed } = await provisionPendingNamespaces()
    if (provisioned > 0 || failed > 0)
      log.info(`[job] ProvisionPendingNamespaces: ${provisioned} provisioned, ${failed} failed`)
  },
})
