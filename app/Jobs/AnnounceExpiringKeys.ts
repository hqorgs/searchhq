import { log } from '@stacksjs/logging'
import { Job } from '@stacksjs/queue'
import { announceExpiringKeys } from '../Support/keyExpiry'
import { oneAtATime } from '../Support/oneAtATime'

export default new Job({
  name: 'AnnounceExpiringKeys',
  description: 'Warn teams about API keys that are about to expire',
  tries: 1,
  timeout: 55,

  async handle() {
    await oneAtATime('AnnounceExpiringKeys', 300, async () => {
      const { queued, failed } = await announceExpiringKeys()
      if (queued > 0 || failed > 0)
        log.info(`[job] AnnounceExpiringKeys: ${queued} projects told, ${failed} failed`)
    })
  },
})
