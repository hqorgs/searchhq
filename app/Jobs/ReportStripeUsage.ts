import { log } from '@stacksjs/logging'
import { Job } from '@stacksjs/queue'
import { reportUsageToStripe } from '../Billing/usage-report'
import { oneAtATime } from '../Support/oneAtATime'

export default new Job({
  name: 'ReportStripeUsage',
  description: 'Send the usage of closed billing periods to Stripe, which charges for it',
  tries: 1,
  timeout: 240,

  async handle() {
    await oneAtATime('ReportStripeUsage', 900, async () => {
      const { reported, failed } = await reportUsageToStripe()
      if (reported > 0)
        log.info(`[job] ReportStripeUsage: the usage of ${reported} periods sent`)
      if (failed > 0)
        throw new Error(`The usage of ${failed} periods could not be sent to Stripe. The log says why.`)
    })
  },
})
