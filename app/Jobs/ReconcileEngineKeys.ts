import { log } from '@stacksjs/logging'
import { Job } from '@stacksjs/queue'
import { reconcileEngineKeys } from '../Support/projectKeys'
import { poolMode } from '../Support/zigSearchPool'
import { oneAtATime } from '../Support/oneAtATime'

export default new Job({
  name: 'ReconcileEngineKeys',
  description: 'Drop API keys from the search engine once they are revoked, replaced or expired, and notice ones it lost',
  tries: 1,
  timeout: 55,

  async handle() {
    await oneAtATime('ReconcileEngineKeys', 300, async () => {
      if (poolMode() === 'unavailable')
        return
      const { dropped, lost, failed } = await reconcileEngineKeys()
      if (dropped > 0 || lost > 0 || failed > 0)
        log.info(`[job] ReconcileEngineKeys: ${dropped} dropped, ${lost} lost, ${failed} failed`)
    })
  },
})
