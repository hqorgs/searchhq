import { Action } from '@stacksjs/actions/runtime'
import { HttpError } from '@stacksjs/error-handling'
import { response } from '@stacksjs/router'
import { calculateInvoicePreview, ensureTeamBilling, updateTeamSpendCap } from '../../Billing/billing'
import { requireTeamFeature } from '../../Support/plan-features'
import { requireTeamId } from '../../Support/projects'

/** A million dollars a month: more is a slip, and would not fit the column. */
const MAX_CAP_CENTS = 100_000_000

export default new Action({
  name: 'UpdateSpendCapAction',
  description: 'Configure or remove the monthly spend cap (in cents) for the current team',
  method: 'PATCH',

  async handle(request) {
    const teamId = await requireTeamId(request)
    // Only an explicit null removes the cap: a misspelled field must not.
    const spendCapCents: unknown = request.has('spend_cap_cents') ? request.get('spend_cap_cents') : undefined
    if (spendCapCents !== null && !(typeof spendCapCents === 'number' && Number.isInteger(spendCapCents) && spendCapCents >= 0 && spendCapCents <= MAX_CAP_CENTS))
      throw new HttpError(422, `spend_cap_cents must be a whole number of cents from 0 to ${MAX_CAP_CENTS}, or null for no cap.`)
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
