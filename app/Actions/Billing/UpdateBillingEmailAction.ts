import { Action } from '@stacksjs/actions/runtime'
import { HttpError } from '@stacksjs/error-handling'
import { response } from '@stacksjs/router'
import { schema } from '@stacksjs/validation/runtime'
import { updateBillingEmail } from '../../Billing/billing'
import { requireTeamId } from '../../Support/projects'

export default new Action({
  name: 'UpdateBillingEmailAction',
  description: 'Choose the address notices about the bill go to; without one they go to everyone who manages billing',
  method: 'PATCH',

  validations: {
    email: { rule: schema.string().email().max(255).optional(), message: 'Enter an email address, or leave it empty.' },
  },

  async handle(request) {
    // Left out or misspelled, it must not clear the address there is.
    if (!request.has('email'))
      throw new HttpError(422, 'Enter an email address, or send null for none.')
    const teamId = await requireTeamId(request)
    const billing = await updateBillingEmail(teamId, String(request.get('email') ?? '').trim() || null)
    return response.json({ data: { billingEmail: billing.billingEmail ?? null } })
  },
})
