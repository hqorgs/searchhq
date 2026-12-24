import { Action } from '@stacksjs/actions/runtime'
import { response } from '@stacksjs/router'
import { calculateInvoicePreview, ensureTeamBilling, updateTeamSpendCap } from '../../Billing/billing'
import { requireTeamFeature } from '../../Support/plan-features'
import { requireTeamId } from '../../Support/projects'

export default new Action({
  name: 'UpdateSpendCapAction',
  description: 'Configure or remove the monthly spend cap (in cents) for the current team',
  method: 'PATCH',

  async handle(request) {
    const teamId = await requireTeamId(request)
    const raw = request.get('spend_cap_cents')
    const spendCapCents = raw === null || raw === undefined || raw === '' ? null : Number(raw)
    // A cap set on a plan that has them stays when the plan ends: raising or
    // removing it must always be possible, or it would be stuck.
    const { spendCapCents: before } = await ensureTeamBilling(teamId)
    if (spendCapCents !== null && (before === null || before === undefined || spendCapCents < Number(before)))
      await requireTeamFeature(teamId, 'spend_caps')
    const billing = await updateTeamSpendCap(teamId, spendCapCents)
    const upcomingInvoice = await calculateInvoicePreview(billing, teamId)
    return response.json({
      data: {
        spendCapCents: billing.spendCapCents ?? null,
        upcomingInvoice,
      },
    })
  },
})
