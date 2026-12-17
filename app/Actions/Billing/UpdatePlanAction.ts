import { Action } from '@stacksjs/actions/runtime'
import { config } from '@stacksjs/config'
import { HttpError } from '@stacksjs/error-handling'
import { response } from '@stacksjs/router'
import { schema } from '@stacksjs/validation/runtime'
import { calculateInvoicePreview, changeTeamPlan, getTierSpec } from '../../Billing/billing'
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
    const tiers = config.searchhq.pool.tiers as Record<string, { comingSoon?: boolean }>
    if (planId in tiers && tiers[planId]?.comingSoon && !config.searchhq.pool.paidTiersEnabled)
      throw new HttpError(409, 'Paid subscription tiers are coming soon. Your team can use the Free tier today.')

    const billing = await changeTeamPlan(teamId, planId)
    const upcomingInvoice = await calculateInvoicePreview(billing, teamId)
    return response.json({
      data: {
        plan: getTierSpec(String(billing.planTier)),
        spendCapCents: billing.spendCapCents ?? null,
        upcomingInvoice,
      },
    })
  },
})
