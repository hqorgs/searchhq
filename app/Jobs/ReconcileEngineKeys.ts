import { log } from '@stacksjs/logging'
import { Job } from '@stacksjs/queue'
import { reconcileEngineKeys } from '../Support/projectKeys'
import { poolMode } from '../Support/zigSearchPool'

export default new Job({
  name: 'ReconcileEngineKeys',
  description: 'Drop API keys from the search engine once they are revoked, replaced or expired',
  tries: 1,
  timeout: 55,

  async handle() {
    if (poolMode() === 'unavailable')
      return
    const { dropped, failed } = await reconcileEngineKeys()
    if (dropped > 0 || failed > 0)
      log.info(`[job] ReconcileEngineKeys: ${dropped} dropped, ${failed} failed`)
  },
})
