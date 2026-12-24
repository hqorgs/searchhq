import { log } from '@stacksjs/logging'
import { Job } from '@stacksjs/queue'
import { dispatchAuditWebhooks } from '../Audit/webhooks'

export default new Job({
  name: 'DispatchAuditWebhooks',
  description: 'Queue new audit entries for the webhooks of the teams that have one',
  tries: 1,
  timeout: 50,

  async handle() {
    const { entries } = await dispatchAuditWebhooks()
    if (entries > 0)
      log.info(`[job] DispatchAuditWebhooks: ${entries} entries queued`)
  },
})
