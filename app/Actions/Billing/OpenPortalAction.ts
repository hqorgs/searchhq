import { Action } from '@stacksjs/actions/runtime'
import { HttpError } from '@stacksjs/error-handling'
import { response } from '@stacksjs/router'
import { ensureTeamBilling } from '../../Billing/billing'
import { billingReady, openPortal, withStripe } from '../../Billing/stripe'
import { requireTeamId } from '../../Support/projects'

export default new Action({
  name: 'OpenPortalAction',
  description: 'Answer Stripe\'s page for the team\'s card, invoices and cancellation',
  method: 'POST',

  async handle(request) {
    const teamId = await requireTeamId(request)
    const { stripeCustomerId } = await ensureTeamBilling(teamId)
    if (!stripeCustomerId)
      throw new HttpError(409, 'Your team has not bought a plan yet, so there is nothing to manage.')
    if (!billingReady())
      throw new HttpError(503, 'Payments are not set up on this server.')
    const url = await withStripe(teamId, 'open the billing portal', () => openPortal(String(stripeCustomerId)))
    return response.json({ data: { url } })
  },
})
