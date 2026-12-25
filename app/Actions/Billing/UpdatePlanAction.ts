import { Action } from '@stacksjs/actions/runtime'
import { config } from '@stacksjs/config'
import { HttpError } from '@stacksjs/error-handling'
import { response } from '@stacksjs/router'
import { schema } from '@stacksjs/validation/runtime'
import { calculateInvoicePreview, changeTeamPlan, ensureTeamBilling, getTierSpec } from '../../Billing/billing'
import { billingReady, changeSubscription, withStripe } from '../../Billing/stripe'
import { ADMIN_PLAN } from '../../Support/plans'
import { requireTeamId } from '../../Support/projects'

export default new Action({
  name: 'UpdatePlanAction',
  description: 'Change the plan of a team, and of its subscription when it has one',
  method: 'POST',

  validations: {
    plan: { rule: schema.string().required(), message: 'Choose a valid plan tier.' },
  },

  async handle(request) {
    const teamId = await requireTeamId(request)
    const planId = String(request.get('plan') ?? '').trim()
    const tiers = config.searchhq.pool.tiers as Record<string, { comingSoon?: boolean, monthlyCents: number, name: string }>
    const current = await ensureTeamBilling(teamId)
    if (current.planTier === ADMIN_PLAN)
      throw new HttpError(409, 'Your team is on the Admin plan. It has no limits and is never billed, so there is nothing to change.')
    const dearer = planId in tiers && Number(tiers[planId]?.monthlyCents) > getTierSpec(String(current.planTier)).monthlyCents
    // A team that pays already can still move down while paid plans are closed.
    if (tiers[planId]?.comingSoon && !config.searchhq.pool.paidTiersEnabled && (dearer || !current.stripeSubscriptionId))
      throw new HttpError(409, 'Paid subscription tiers are coming soon. Your team can use the Free tier today.')
    let payUrl: string | null = null
    if (current.stripeSubscriptionId && planId in tiers) {
      if (!billingReady())
        throw new HttpError(503, 'Payments are not set up on this server.')
      if (dearer && current.stripeStatus !== 'active')
        throw new HttpError(409, 'Your last payment failed. Update your card before you move to a larger plan.')
      payUrl = (await withStripe(teamId, `change to ${planId}`, () => changeSubscription(teamId, planId))).payUrl
    }
    // Without a subscription a paid tier is only reached by paying for it: this
    // endpoint never grants one.
    else if (planId in tiers && Number(tiers[planId]?.monthlyCents) > 0) {
      throw new HttpError(402, `The ${tiers[planId]?.name} plan starts with checkout.`)
    }
    else {
      await changeTeamPlan(teamId, planId)
    }

    const billing = await ensureTeamBilling(teamId)
    const upcomingInvoice = await calculateInvoicePreview(billing, teamId)
    return response.json({
      data: {
        plan: getTierSpec(String(billing.planTier)),
        nextPlan: billing.pendingPlanTier ? getTierSpec(String(billing.pendingPlanTier)) : null,
        periodEnd: String(billing.periodEnd),
        spendCapCents: billing.spendCapCents ?? null,
        // Where to pay for the change when the card was declined or its bank asks for more. It starts then.
        payUrl,
        upcomingInvoice,
      },
    })
  },
})
