import { log } from '@stacksjs/logging'
import { Job } from '@stacksjs/queue'
import { purgeNamespaces, watchPurges } from '../Support/erase'
import { oneAtATime } from '../Support/oneAtATime'

export default new Job({
  name: 'PurgeNamespaces',
  description: 'Have the search engine erase the documents and keys of deleted projects',
  tries: 1,
  timeout: 55,

  async handle() {
    await oneAtATime('PurgeNamespaces', 300, async () => {
      const { purged, failed } = await purgeNamespaces()
      if (purged > 0 || failed > 0)
        log.info(`[job] PurgeNamespaces: ${purged} erased, ${failed} failed`)
      await watchPurges()
    })
  },
})
