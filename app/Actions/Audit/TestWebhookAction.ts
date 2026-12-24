import type { TeamAuthRequest } from '@stacksjs/auth'
import { Action } from '@stacksjs/actions/runtime'
import { response } from '@stacksjs/router'
import { testTeamWebhook } from '../../Audit/webhooks'
import { requireTeamId } from '../../Support/projects'

/** `POST /api/audit-log/webhooks/{webhook}/test` */
export default new Action({
  name: 'TestWebhookAction',
  description: 'Send a test event to a webhook',
  method: 'POST',

  async handle(request) {
    const teamId = await requireTeamId(request as unknown as TeamAuthRequest)
    await testTeamWebhook(teamId, String(request.getParam('webhook') ?? ''))
    return response.json({ data: { queued: true } }, { status: 202 })
  },
})
