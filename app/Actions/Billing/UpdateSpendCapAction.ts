import { Action } from '@stacksjs/actions/runtime'
import { response } from '@stacksjs/router'
import { calculateInvoicePreview, updateTeamSpendCap } from '../../Billing/billing'
import { requireTeamId } from '../../Support/projects'

export default new Action({
  name: 'UpdateSpendCapAction',
  description: 'Configure or remove the monthly spend cap (in cents) for the current team',
  method: 'PATCH',

  async handle(request) {
    const teamId = await requireTeamId(request)
    const raw = request.get('spend_cap_cents')
    const spendCapCents = raw === null || raw === undefined || raw === '' ? null : Number(raw)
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
