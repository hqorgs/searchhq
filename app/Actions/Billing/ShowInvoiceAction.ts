import { Action } from '@stacksjs/actions/runtime'
import { HttpError } from '@stacksjs/error-handling'
import { response } from '@stacksjs/router'
import { findClosedInvoice } from '../../Billing/billing'
import { requireTeamId } from '../../Support/projects'

export default new Action({
  name: 'ShowInvoiceAction',
  description: 'One closed invoice of the current team',
  method: 'GET',

  async handle(request) {
    const invoice = await findClosedInvoice(await requireTeamId(request), String(request.getParam('invoice')))
    if (!invoice)
      throw new HttpError(404, 'This team has no such invoice.')
    return response.json({ data: invoice })
  },
})
