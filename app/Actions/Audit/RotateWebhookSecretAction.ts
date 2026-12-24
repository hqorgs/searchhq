import type { TeamAuthRequest } from '@stacksjs/auth'
import { Action } from '@stacksjs/actions/runtime'
import { response } from '@stacksjs/router'
import { rotateTeamWebhook } from '../../Audit/webhooks'
import { requireTeamId } from '../../Support/projects'

/** `POST /api/audit-log/webhooks/{webhook}/rotate`: the old secret signs as well for a day. */
export default new Action({
  name: 'RotateWebhookSecretAction',
  description: 'Replace a webhook\'s signing secret',
  method: 'POST',

  async handle(request) {
    const teamId = await requireTeamId(request as unknown as TeamAuthRequest)
    return response.json({ data: await rotateTeamWebhook(teamId, String(request.getParam('webhook') ?? '')) }, { headers: { 'Cache-Control': 'private, no-store' } })
  },
})
