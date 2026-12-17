import { Action } from '@stacksjs/actions/runtime'
import { response } from '@stacksjs/router'
import { calculateInvoicePreview, ensureTeamBilling } from '../../Billing/billing'
import { requireTeamId } from '../../Support/projects'

export default new Action({
  name: 'ListInvoicesAction',
  description: 'List upcoming and historical invoices for the current team',
  method: 'GET',

  async handle(request) {
    const teamId = await requireTeamId(request)
    const billing = await ensureTeamBilling(teamId)
    const upcoming = await calculateInvoicePreview(billing, teamId)
    return response.json({
      data: [upcoming],
    })
  },
})
