import { Action } from '@stacksjs/actions/runtime'
import { response } from '@stacksjs/router'
import { revokeManagementKey } from '../../Support/managementKeys'
import { requireTeamId } from '../../Support/projects'

export default new Action({
  name: 'RevokeManagementKeyAction',
  description: 'Revoke a management key at once',
  method: 'DELETE',

  async handle(request) {
    const id = String(request.getParam('key'))
    await revokeManagementKey(await requireTeamId(request), id)
    return response.json({ data: { id, revoked: true } })
  },
})
