import { Action } from '@stacksjs/actions/runtime'
import { config } from '@stacksjs/config'
import { HttpError } from '@stacksjs/error-handling'
import { response } from '@stacksjs/router'
import { schema } from '@stacksjs/validation/runtime'
import { ensureTeamBilling } from '../../Billing/billing'
import { billingReady, startCheckout, withStripe } from '../../Billing/stripe'
import { auditBilling } from '../../Support/audit'
import { requireTeamId } from '../../Support/projects'

export default new Action({
  name: 'StartCheckoutAction',
  description: 'Start buying a paid plan and answer Stripe\'s page to pay on',
  method: 'POST',

  validations: {
    plan: { rule: schema.string().required(), message: 'Choose a plan.' },
  },

  async handle(request) {
    const teamId = await requireTeamId(request)
    const planId = String(request.get('plan') ?? '').trim()
    const tiers = config.searchhq.pool.tiers as Record<string, { monthlyCents: number }>
    if (!(Object.hasOwn(tiers, planId) && tiers[planId]!.monthlyCents > 0))
      throw new HttpError(422, 'Choose one of the paid plans.')
    if (!config.searchhq.pool.paidTiersEnabled)
      throw new HttpError(409, 'Paid subscription tiers are coming soon. Your team can use the Free tier today.')
    if (!billingReady())
      throw new HttpError(503, 'Payments are not set up on this server.')
    const billing = await ensureTeamBilling(teamId)
    if (billing.stripeSubscriptionId)
      throw new HttpError(409, 'Your team already has a subscription. Change its plan instead.')

    const user = await request.user()
    const url = await withStripe(teamId, `start checkout for ${planId}`, () => startCheckout({ teamId, tierId: planId, email: String(user?.email ?? '') }))
    await auditBilling('checkout_started', teamId, billing, { properties: { tier: planId } })
    return response.json({ data: { url } })
  },
})
