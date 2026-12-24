import type { TeamAuthRequest } from '@stacksjs/auth'
import { Action } from '@stacksjs/actions/runtime'
import { response } from '@stacksjs/router'
import { teamWebhooks } from '../../Audit/webhooks'
import { requireTeamId } from '../../Support/projects'

/** `GET /api/audit-log/webhooks`: the addresses and their last deliveries. Never a secret. */
export default new Action({
  name: 'ListWebhooksAction',
  description: 'List where the team\'s audit entries are sent',
  method: 'GET',

  async handle(request) {
    const teamId = await requireTeamId(request as unknown as TeamAuthRequest)
    return response.json({ data: await teamWebhooks(teamId) })
  },
})
