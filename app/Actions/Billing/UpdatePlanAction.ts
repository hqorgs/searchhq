import { Action } from '@stacksjs/actions/runtime'
import { config } from '@stacksjs/config'
import { HttpError } from '@stacksjs/error-handling'
import { response } from '@stacksjs/router'
import { schema } from '@stacksjs/validation/runtime'
import { calculateInvoicePreview, changeTeamPlan, ensureTeamBilling, getTierSpec } from '../../Billing/billing'
import { requireTeamId } from '../../Support/projects'

export default new Action({
  name: 'UpdatePlanAction',
  description: 'Switch the team shared-pool plan tier and immediately sync quotas to active project namespaces',
  method: 'POST',

  validations: {
    plan: { rule: schema.string().required(), message: 'Choose a valid plan tier.' },
  },

  async handle(request) {
    const teamId = await requireTeamId(request)
    const planId = String(request.get('plan') ?? '').trim()
    const tiers = config.searchhq.pool.tiers as Record<string, { comingSoon?: boolean, monthlyCents: number, name: string }>
    if (planId in tiers && tiers[planId]?.comingSoon && !config.searchhq.pool.paidTiersEnabled)
      throw new HttpError(409, 'Paid subscription tiers are coming soon. Your team can use the Free tier today.')
    // A paid tier is only reached by paying for it: Stripe checkout calls
    // changeTeamPlan once the subscription exists. This endpoint never grants one.
    if (planId in tiers && Number(tiers[planId]?.monthlyCents) > 0)
      throw new HttpError(402, `The ${tiers[planId]?.name} plan starts with checkout, which is not open yet.`)
    // Leaving a paid plan means ending its subscription first, not just the plan here.
    const current = await ensureTeamBilling(teamId)
    if (current.stripeSubscriptionId)
      throw new HttpError(409, 'Cancel your subscription in the billing portal to change to this plan.')

    const billing = await changeTeamPlan(teamId, planId)
    const upcomingInvoice = await calculateInvoicePreview(billing, teamId)
    return response.json({
      data: {
        plan: getTierSpec(String(billing.planTier)),
        nextPlan: billing.pendingPlanTier ? getTierSpec(String(billing.pendingPlanTier)) : null,
        periodEnd: String(billing.periodEnd),
        spendCapCents: billing.spendCapCents ?? null,
        upcomingInvoice,
      },
    })
  },
})
