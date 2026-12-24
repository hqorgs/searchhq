import type { TeamAuthRequest } from '@stacksjs/auth'
import { Action } from '@stacksjs/actions/runtime'
import { response } from '@stacksjs/router'
import { removeTeamWebhook } from '../../Audit/webhooks'
import { requireTeamId } from '../../Support/projects'

/** `DELETE /api/audit-log/webhooks/{webhook}` */
export default new Action({
  name: 'RemoveWebhookAction',
  description: 'Stop sending audit entries to an address',
  method: 'DELETE',

  async handle(request) {
    const teamId = await requireTeamId(request as unknown as TeamAuthRequest)
    await removeTeamWebhook(teamId, String(request.getParam('webhook') ?? ''))
    return response.json({ data: { deleted: true } })
  },
})
