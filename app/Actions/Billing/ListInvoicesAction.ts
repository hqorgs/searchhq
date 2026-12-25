import { Action } from '@stacksjs/actions/runtime'
import { HttpError } from '@stacksjs/error-handling'
import { response } from '@stacksjs/router'
import { calculateInvoicePreview, ensureTeamBilling, listClosedInvoices } from '../../Billing/billing'
import { requireTeamId } from '../../Support/projects'

export default new Action({
  name: 'ListInvoicesAction',
  description: 'List upcoming and historical invoices for the current team, or with `before` the ones older than a month',
  method: 'GET',

  async handle(request) {
    const teamId = await requireTeamId(request)
    const before = String(request.get('before') ?? '')
    if (before && !/^\d{4}-(?:0[1-9]|1[0-2])$/.test(before))
      throw new HttpError(422, 'before must be a month, such as 2026-11.')
    // The open period first, then the closed ones, newest first.
    const upcoming = before ? [] : [await calculateInvoicePreview(await ensureTeamBilling(teamId), teamId)]
    const { invoices, more } = await listClosedInvoices(teamId, before || undefined)
    return response.json({ data: [...upcoming, ...invoices], more })
  },
})
