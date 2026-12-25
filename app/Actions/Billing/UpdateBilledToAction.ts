import type { BilledTo } from '../../Billing/billing'
import { Action } from '@stacksjs/actions/runtime'
import { HttpError } from '@stacksjs/error-handling'
import { response } from '@stacksjs/router'
import { updateBilledTo } from '../../Billing/billing'
import { requireTeamId } from '../../Support/projects'

/** Every country writes these differently: only what no tax number has is refused. */
const TAX_ID = /^[A-Z0-9][A-Z0-9 ./-]{3,31}$/

export default new Action({
  name: 'UpdateBilledToAction',
  description: 'Set the company, address and tax number the team\'s invoices are made out to',
  method: 'PATCH',

  async handle(request) {
    const teamId = await requireTeamId(request)
    // All three each time: a field left out must not quietly clear what is there.
    const read = (field: string, most: number): string | null => {
      if (!request.has(field))
        throw new HttpError(422, `Send company_name, company_address and tax_id, with null for one you leave empty. ${field} is missing.`)
      const value = request.get(field) as unknown
      if (value !== null && typeof value !== 'string')
        throw new HttpError(422, `${field} must be text or null.`)
      const text = (value ?? '').split(/\r?\n/).map((line: string) => line.trim()).filter(Boolean).join('\n')
      if (text.length > most)
        throw new HttpError(422, `${field} can have at most ${most} characters.`)
      return text || null
    }
    const details: BilledTo = {
      companyName: read('company_name', 200),
      companyAddress: read('company_address', 500),
      taxId: read('tax_id', 32)?.toUpperCase() ?? null,
    }
    if (details.companyName?.includes('\n'))
      throw new HttpError(422, 'company_name must be one line.')
    if (details.taxId && !TAX_ID.test(details.taxId))
      throw new HttpError(422, 'That does not look like a tax number. Use letters, digits, spaces, dots, dashes and slashes.')
    return response.json({ data: await updateBilledTo(teamId, details) })
  },
})
