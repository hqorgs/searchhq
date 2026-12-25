import type { PoolTierId } from '../../Support/zigSearchPool'
import { Action } from '@stacksjs/actions/runtime'
import { config } from '@stacksjs/config'
import { response } from '@stacksjs/router'
import { billedToOf, calculateInvoicePreview, computeOverageCents, dedicatedCentsSoFar, dedicatedHoursSoFar, ensureTeamBilling, getTierSpec, usageLimit } from '../../Billing/billing'
import { billingReady } from '../../Billing/stripe'
import { requireTeamId } from '../../Support/projects'

export default new Action({
  name: 'BillingSummaryAction',
  description: 'Return current team plan, metered usage, spend cap, and upcoming invoice preview',
  method: 'GET',

  async handle(request) {
    const teamId = await requireTeamId(request)
    const billing = await ensureTeamBilling(teamId)
    const tier = getTierSpec(String(billing.planTier ?? 'free'))
    const upcomingInvoice = await calculateInvoicePreview(billing, teamId)

    return response.json({
      data: {
        plan: tier,
        // A cheaper plan that starts when this period ends.
        nextPlan: billing.pendingPlanTier ? getTierSpec(String(billing.pendingPlanTier)) : null,
        limit: usageLimit(billing, await dedicatedCentsSoFar(teamId, billing)),
        usage: {
          monthlySearches: Number(billing.monthlySearches ?? 0),
          includedSearches: tier.includedSearches,
          dedicatedHours: await dedicatedHoursSoFar(teamId, billing),
          overageCents: computeOverageCents(tier.id as PoolTierId, Number(billing.monthlySearches ?? 0)),
        },
        spendCapCents: billing.spendCapCents ?? null,
        billingEmail: billing.billingEmail ?? null,
        billedTo: billedToOf(billing),
        stripeConnected: Boolean(billing.stripeCustomerId),
        subscribed: Boolean(billing.stripeSubscriptionId),
        // A renewal was declined: Stripe tries again, and ends the plan when it gives up.
        paymentFailed: Boolean(billing.stripeSubscriptionId) && billing.stripeStatus !== 'active' && billing.stripeStatus !== 'trialing',
        paidTiersEnabled: Boolean(config.searchhq.pool.paidTiersEnabled),
        checkoutReady: billingReady(),
        upcomingInvoice,
        availablePlans: Object.values(config.searchhq.pool.tiers),
      },
    })
  },
})
