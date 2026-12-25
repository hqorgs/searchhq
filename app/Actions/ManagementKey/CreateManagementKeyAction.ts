import type { KeyAccess } from '../../Support/managementKeys'
import { Action } from '@stacksjs/actions/runtime'
import { HttpError } from '@stacksjs/error-handling'
import { response } from '@stacksjs/router'
import { expiryDate } from '../../Support/apiKeys'
import { givenName, refuseUnknownFields } from '../../Support/input'
import { createManagementKey, KEY_ACCESSES } from '../../Support/managementKeys'
import { requireTeamId } from '../../Support/projects'

/** `POST /api/management-keys` `{ name, access, expires_at? }`. The key is in this answer only. */
export default new Action({
  name: 'CreateManagementKeyAction',
  description: 'Create a key that manages the team\'s projects through the API',
  method: 'POST',

  async handle(request) {
    // A misspelled `expires_at` would make a key that never ends.
    refuseUnknownFields(request, ['name', 'access', 'expires_at'])
    const teamId = await requireTeamId(request)
    const access = String(request.get('access') ?? '') as KeyAccess
    if (!KEY_ACCESSES.includes(access))
      throw new HttpError(422, `access must be one of ${KEY_ACCESSES.join(', ')}.`)
    const name = givenName(request.get('name'), 'A key needs a name of at most 100 characters.')
    const created = await createManagementKey(teamId, { name, access, expiresAt: expiryDate(request.get('expires_at')) })
    return response.json({ data: created }, { status: 201, headers: { 'Cache-Control': 'private, no-store' } })
  },
})
