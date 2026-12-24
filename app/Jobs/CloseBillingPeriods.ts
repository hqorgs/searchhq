import { log } from '@stacksjs/logging'
import { Job } from '@stacksjs/queue'
import { closeEndedPeriods } from '../Billing/billing'
import { oneAtATime } from '../Support/oneAtATime'

export default new Job({
  name: 'CloseBillingPeriods',
  description: 'Close every billing period that has ended, one invoice for each month',
  tries: 1,
  timeout: 240,

  async handle() {
    await oneAtATime('CloseBillingPeriods', 900, async () => {
      const { teams, failed } = await closeEndedPeriods()
      if (teams > 0)
        log.info(`[job] CloseBillingPeriods: ended periods closed for ${teams} teams`)
      if (failed > 0)
        throw new Error(`${failed} teams still have an ended billing period open. The log says why.`)
    })
  },
})
